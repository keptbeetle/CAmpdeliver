import type { TextInput as NativeTextInput } from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery } from "@tanstack/react-query";

import type { Role } from "~/demo/simulation";
import { CampusSignup } from "~/components/app/CampusSignup";
import { BaoThumbnail } from "~/components/app/DeliveryArt";
import { easeOut, quickFade } from "~/components/app/motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { ProfileRecovery } from "~/components/app/ProfileRecovery";
import { fillPhoto, layout, radius, shadow } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { AppButton, InlineNotice, LoadingState } from "~/components/app/ui";
import { DemoSession } from "~/demo/DemoSession";
import { demoLogin } from "~/demo/simulation";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { queryClient, trpc } from "~/utils/api";
import { supabase } from "~/utils/auth";
import { profileGate } from "~/utils/recovery";
import authPhoto from "../../assets/campus-green-hero.webp";

const EMAIL_OTP_LENGTH = 8;

function isValidEmailOtp(code: string) {
  return code.length === EMAIL_OTP_LENGTH && /^\d+$/.test(code);
}

function normalizeSignupPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  const subscriber =
    digits.length === 10
      ? digits
      : digits.length === 12 && digits.startsWith("91")
        ? digits.slice(2)
        : null;
  if (!subscriber || !/^[6-9]\d{9}$/.test(subscriber)) return null;
  return `+91${subscriber}`;
}

function normalizeEmail(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null;
}

export default function AuthScreen() {
  const [guest, setGuest] = useState<Role | null>(null);
  const { session, isLoading } = useAuthSession();
  const exit = useCallback(() => setGuest(null), []);
  useFocusEffect(useCallback(() => exit, [exit]));
  if (guest && (session || isLoading)) setGuest(null);
  // Never mint a Supabase session or mount the authenticated navigator for a demo.
  if (guest && !session && !isLoading)
    return <DemoSession initialRole={guest} exit={exit} />;
  return <CampusAuth onDemo={setGuest} />;
}

function CampusAuth({ onDemo }: { onDemo: (role: Role) => void }) {
  const { styles, colors } = useStyles();

  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 880;
  const reduceMotion = useReducedMotion();
  const { isLoading: checkingSession, session } = useAuthSession();
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [hostelName, setHostelName] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const backToSignIn = useCallback(() => setIsSignUp(false), []);
  const [otpCode, setOtpCode] = useState("");
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [timer, setTimer] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const otpInputRef = useRef<NativeTextInput>(null);
  const [signupCompletionInFlight, setSignupCompletionInFlight] =
    useState(false);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.get() }],
  }));

  const requestOtpMutation = useMutation(
    trpc.auth.requestSignupEmailOtp.mutationOptions(),
  );
  const completeSignupMutation = useMutation(
    trpc.auth.completeSignup.mutationOptions(),
  );
  const signInMutation = useMutation(
    trpc.auth.signInWithIdentifier.mutationOptions(),
  );
  const profileState = useQuery({
    ...trpc.auth.hasProfile.queryOptions(),
    enabled: Boolean(session) && !checkingSession,
    retry: false,
  });
  const gate = profileGate(profileState);

  useFocusEffect(
    useCallback(() => {
      if (checkingSession || signupCompletionInFlight || !session) return;
      if (gate === "ready") {
        router.replace("/" as never);
        return;
      }
      if (gate === "setup") {
        setIsSignUp(true);
        setStep(0);
        void supabase.auth.signOut({ scope: "local" });
      }
    }, [checkingSession, gate, router, session, signupCompletionInFlight]),
  );

  useEffect(() => {
    if (timer <= 0 || session) return;
    const interval = setInterval(
      () => setTimer((previous) => Math.max(0, previous - 1)),
      1000,
    );
    return () => clearInterval(interval);
  }, [timer, session]);

  useEffect(() => {
    if (step !== 2) return;
    const timeout = setTimeout(() => otpInputRef.current?.focus(), 180);
    return () => clearTimeout(timeout);
  }, [step]);

  const setError = (message: string) => {
    setAuthError(message);
    if (!reduceMotion) {
      const timing = {
        duration: 60,
        easing: easeOut,
        reduceMotion: ReduceMotion.System,
      };
      shake.set(
        withSequence(
          withTiming(4, timing),
          withTiming(-3, timing),
          withTiming(0, timing),
        ),
      );
    }
  };

  const handleSignIn = async () => {
    if (checkingSession || session || authLoading) return;
    if (!identifier.trim() || !password) {
      setError("Enter your college email or phone number and password.");
      return;
    }
    const demo = demoLogin(identifier, password);
    if (demo === "invalid") {
      setError("The email/phone number or password is incorrect.");
      return;
    }
    if (demo) {
      onDemo(demo);
      return;
    }
    setAuthError(null);
    setAuthLoading(true);
    let networkStage: "login" | "session" = "login";
    try {
      const result = await signInMutation.mutateAsync({
        identifier: identifier.trim(),
        password,
      });
      queryClient.removeQueries({
        queryKey: trpc.auth.hasProfile.queryKey(),
      });

      networkStage = "session";
      const { error } = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (error) throw error;

      // AuthScreen's session/profile effect owns entry into the app after
      // identity cache cleanup. Avoid a competing imperative redirect here.
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to sign in.";
      if (
        /network request failed|networkerror|failed to fetch|timed?\s?out/i.test(
          message,
        )
      ) {
        console.warn("Sign-in network stage failed:", networkStage);
        const networkMessage =
          networkStage === "login"
            ? "Cannot reach the CAmpDeliver login service. Please try again."
            : "You are signed in, but profile verification could not be reached. Please try again.";
        setError(networkMessage);
      } else {
        setError(message);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendOtp = async () => {
    if (
      !name.trim() ||
      !hostelName.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !password
    ) {
      setError("Complete all account details before continuing.");
      return;
    }
    const signupEmail = normalizeEmail(email);
    if (!signupEmail) {
      setError("Enter your valid IIITDMJ student email address.");
      return;
    }
    const signupPhone = normalizeSignupPhone(phone);
    if (!signupPhone) {
      setError(
        "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
      );
      return;
    }
    if (password.length < 8 || password.length > 72) {
      setError("Password must be between 8 and 72 characters.");
      return;
    }

    setAuthError(null);
    setAuthLoading(true);
    try {
      const result = await requestOtpMutation.mutateAsync({
        email: signupEmail,
        phoneNumber: signupPhone,
      });
      setEmail(result.email);
      setStep(2);
      setOtpCode("");
      setTimer(result.resendAfterSeconds);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to send the verification email.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (codeToVerify: string) => {
    if (authLoading || !isValidEmailOtp(codeToVerify)) return;
    const signupEmail = normalizeEmail(email);
    const signupPhone = normalizeSignupPhone(phone);
    if (!signupEmail || !signupPhone) {
      setError(
        "Return to account details and check your email and phone number.",
      );
      return;
    }

    setAuthError(null);
    setAuthLoading(true);
    setSignupCompletionInFlight(true);
    let emailVerified = false;
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: signupEmail,
        token: codeToVerify,
        type: "email",
      });
      if (verifyError) throw verifyError;
      emailVerified = true;

      const { error: passwordError } = await supabase.auth.updateUser({
        password,
        data: { name: name.trim() },
      });
      if (passwordError) throw passwordError;

      const createdProfile = await completeSignupMutation.mutateAsync({
        name: name.trim(),
        hostelName: hostelName.trim(),
        phoneNumber: signupPhone,
      });
      queryClient.setQueryData(trpc.auth.hasProfile.queryKey(), {
        hasProfile: true,
      });
      queryClient.setQueryData(
        trpc.auth.getMyProfile.queryKey(),
        createdProfile,
      );
      // The session/profile effect enters the app once signup completes.
    } catch (error) {
      if (emailVerified) {
        await supabase.auth.signOut({ scope: "local" });
      }
      setOtpCode("");
      setError(
        error instanceof Error
          ? error.message
          : "Verification failed. Check the email code and try again.",
      );
    } finally {
      setSignupCompletionInFlight(false);
      setAuthLoading(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${remaining
      .toString()
      .padStart(2, "0")}`;
  };

  if (
    checkingSession ||
    signupCompletionInFlight ||
    (session && (gate === "loading" || gate === "ready"))
  ) {
    return (
      <View style={styles.loadingRoot}>
        <LoadingState
          title="Opening CAmpDeliver"
          copy="Restoring your secure campus session."
        />
      </View>
    );
  }

  if (session && (gate === "retry" || gate === "expired")) {
    return (
      <View style={styles.loadingRoot}>
        <ProfileRecovery
          expired={gate === "expired"}
          retry={() => void profileState.refetch({ cancelRefetch: false })}
        />
      </View>
    );
  }
  if (isSignUp && step === 0) {
    return <CampusSignup onContinue={() => setStep(1)} onBack={backToSignIn} />;
  }

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardRoot}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={[styles.authLayout, wide && styles.authLayoutWide]}>
            <View style={[styles.feature, wide && styles.featureWide]}>
              <View
                style={[styles.featureCopy, wide && styles.featureCopyWide]}
              >
                <View style={styles.brandRow}>
                  <View style={styles.logo}>
                    <BaoThumbnail pose="wave" size={34} />
                  </View>
                  <Text style={styles.title}>CampDeliver</Text>
                </View>
                <Text
                  style={[
                    styles.featureHeadline,
                    wide && styles.featureHeadlineWide,
                  ]}
                >
                  Campus food at your door
                </Text>
              </View>
              <View style={styles.featureImage}>
                <Image
                  source={authPhoto}
                  accessible={false}
                  resizeMode="contain"
                  style={fillPhoto}
                />
              </View>
            </View>
            <View style={[styles.authForm, wide && styles.authFormWide]}>
              <View style={styles.heroCopyWrap}>
                <Text accessibilityRole="header" style={styles.heroTitle}>
                  {isSignUp
                    ? "Create your campus delivery account"
                    : "Welcome back"}
                </Text>
                <Text style={styles.subtitle}>
                  {isSignUp
                    ? "Use your IIITDMJ email to verify your account and add a phone number for deliveries."
                    : "Sign in with your college email or registered phone number."}
                </Text>
              </View>

              <Animated.View
                key={step}
                entering={quickFade}
                style={[styles.card, shakeStyle]}
              >
                {isSignUp ? (
                  <View style={styles.stepRow}>
                    <AuthStep
                      active
                      label="Account"
                      number="1"
                      done={step === 2}
                    />
                    <View
                      style={[
                        styles.stepLine,
                        step === 2 && styles.stepLineDone,
                      ]}
                    />
                    <AuthStep active={step === 2} label="Email" number="2" />
                  </View>
                ) : null}

                {!isSignUp ? (
                  <>
                    <Field
                      label="College email or phone number"
                      value={identifier}
                      onChangeText={setIdentifier}
                      placeholder="Email or phone number"
                      autoComplete="username"
                    />
                    <Field
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Your password"
                      secureTextEntry
                      autoComplete="current-password"
                    />
                    {authError ? (
                      <InlineNotice
                        tone="danger"
                        icon="alert-circle"
                        title="Sign in needs attention"
                        copy={authError}
                      />
                    ) : null}
                    <AppButton
                      label="Sign In"
                      loading={authLoading}
                      onPress={() => void handleSignIn()}
                    />
                  </>
                ) : step === 1 ? (
                  <>
                    <Field
                      label="Name"
                      value={name}
                      onChangeText={setName}
                      placeholder="Your name"
                      autoCapitalize="words"
                    />
                    <Field
                      label="Hostel Name"
                      value={hostelName}
                      onChangeText={setHostelName}
                      placeholder="Hostel block"
                      autoCapitalize="words"
                    />
                    <Field
                      label="IIITDMJ student email"
                      value={email}
                      onChangeText={setEmail}
                      keyboardType="email-address"
                      placeholder="rollnumber@iiitdmj.ac.in"
                    />
                    <Field
                      label="Phone number"
                      value={phone}
                      onChangeText={(value) =>
                        setPhone(value.replace(/[^\d+\-\s()]/g, ""))
                      }
                      keyboardType="phone-pad"
                      placeholder="98765 43210"
                    />
                    <Text style={styles.fieldHint}>
                      Required for delivery contact. We do not send an OTP to
                      this number.
                    </Text>
                    <Field
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      placeholder="8–72 characters"
                      secureTextEntry
                    />
                    <InlineNotice
                      tone="info"
                      icon="mail"
                      title="College email verification"
                      copy="We will send an 8-digit one-time code to your official college inbox."
                    />
                    {authError ? (
                      <InlineNotice
                        tone="danger"
                        icon="alert-circle"
                        title="Check your details"
                        copy={authError}
                      />
                    ) : null}
                    <AppButton
                      label="Send Email Verification Code"
                      loading={authLoading}
                      onPress={() => void handleSendOtp()}
                    />
                  </>
                ) : (
                  <>
                    <View style={styles.verifyIntro}>
                      <View style={styles.verifyIcon}>
                        <Feather name="mail" size={20} color={colors.primary} />
                      </View>
                      <Text style={styles.verifyTitle}>
                        Verify your college email
                      </Text>
                      <Text style={styles.verifyCopy}>
                        Enter the 8-digit code sent to {email}. Check spam or
                        junk if it does not appear in your inbox.
                      </Text>
                    </View>
                    <InlineNotice
                      tone="success"
                      icon="check-circle"
                      title="Verification email sent"
                      copy="Only this email code is required. Your phone number is not OTP-verified."
                    />
                    <TextInput
                      ref={otpInputRef}
                      accessibilityLabel="Enter email verification code"
                      value={otpCode}
                      onChangeText={(value) =>
                        setOtpCode(
                          value.replace(/\D/g, "").slice(0, EMAIL_OTP_LENGTH),
                        )
                      }
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="one-time-code"
                      placeholder="00000000"
                      placeholderTextColor={colors.faint}
                      style={styles.otpInput}
                    />
                    <View style={styles.resendRow}>
                      <Text style={styles.timerText}>
                        {timer > 0
                          ? `New code in ${formatTimer(timer)}`
                          : "You can request another code."}
                      </Text>
                      <MotionPressable
                        accessibilityRole="button"
                        disabled={timer > 0 || authLoading}
                        onPress={() => void handleSendOtp()}
                        contentStyle={styles.resendButton}
                      >
                        <Text
                          style={[
                            styles.resendText,
                            timer > 0 && styles.disabledText,
                          ]}
                        >
                          Resend
                        </Text>
                      </MotionPressable>
                    </View>
                    {authError ? (
                      <InlineNotice
                        tone="danger"
                        icon="alert-circle"
                        title="Code not accepted"
                        copy={authError}
                      />
                    ) : null}
                    <AppButton
                      label="Verify Email & Create Account"
                      loading={authLoading}
                      disabled={!isValidEmailOtp(otpCode)}
                      onPress={() => void handleVerifyOtp(otpCode)}
                    />
                    <AppButton
                      label="Back to details"
                      icon="arrow-left"
                      tone="quiet"
                      onPress={() => {
                        setStep(1);
                        setOtpCode("");
                        setAuthError(null);
                      }}
                    />
                  </>
                )}

                <View style={styles.switchRow}>
                  <Text style={styles.switchCopy}>
                    {isSignUp
                      ? "Already have an account?"
                      : "New to CAmpDeliver?"}
                  </Text>
                  <MotionPressable
                    accessibilityRole="button"
                    disabled={authLoading}
                    contentStyle={styles.switchButton}
                    style={({ pressed }) => [pressed && styles.pressed]}
                    onPress={() => {
                      setIsSignUp((value) => !value);
                      setStep(0);
                      setOtpCode("");
                      setAuthError(null);
                    }}
                  >
                    <Text style={styles.switchAction}>
                      {isSignUp ? "Sign In" : "Create Account"}
                    </Text>
                  </MotionPressable>
                </View>
              </Animated.View>

              <Text style={styles.footerCopy}>
                For the IIITDMJ campus community
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AuthStep({
  active,
  done = false,
  label,
  number,
}: {
  active: boolean;
  done?: boolean;
  label: string;
  number: string;
}) {
  const { styles, colors } = useStyles();

  return (
    <View style={styles.authStep}>
      <View style={[styles.stepDot, active && styles.stepDotActive]}>
        {done ? (
          <Feather name="check" size={13} color={colors.white} />
        ) : (
          <Text style={[styles.stepNumber, active && styles.stepNumberActive]}>
            {number}
          </Text>
        )}
      </View>
      <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>
        {label}
      </Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize = "none",
  autoComplete,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: "default" | "phone-pad" | "email-address";
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoComplete?: "username" | "current-password";
}) {
  const { styles, colors } = useStyles();

  const [visible, setVisible] = useState(false);
  const hidden = Boolean(secureTextEntry && !visible);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          secureTextEntry={hidden}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          autoCorrect={false}
          style={styles.input}
        />
        {secureTextEntry ? (
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Conceal entry" : "Reveal entry"}
            onPress={() => setVisible((current) => !current)}
            style={styles.eyeButton}
          >
            <Feather
              name={visible ? "eye-off" : "eye"}
              size={17}
              color={colors.muted}
            />
          </MotionPressable>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, palette }) =>
  StyleSheet.create({
    authStep: { alignItems: "center", gap: 5 },
    authForm: { flexShrink: 1, minWidth: 0 },
    authFormWide: { alignSelf: "center", flex: 1, maxWidth: 470 },
    authLayout: { alignSelf: "center", gap: 20, maxWidth: 500, width: "100%" },
    authLayoutWide: {
      flexDirection: "row",
      gap: 48,
      maxWidth: layout.storefront,
    },
    brandRow: { alignItems: "center", flexDirection: "row", gap: 11 },
    card: {
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderRadius: radius.xl,
      borderWidth: 1,
      gap: 14,
      padding: 20,
      ...shadow,
    },
    disabledText: { color: colors.faint },
    eyeButton: {
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      position: "absolute",
      right: 2,
      top: 0,
      width: 48,
    },
    field: { gap: 7 },
    feature: {
      backgroundColor: palette.hero,
      borderColor: colors.border,
      borderRadius: radius.xl,
      borderWidth: 1,
      flexDirection: "row",
      overflow: "hidden",
    },
    featureWide: { flex: 1.2, flexDirection: "column", minHeight: 560 },
    featureCopy: { flex: 5, gap: 14, padding: 16 },
    featureCopyWide: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: "auto",
      padding: 32,
    },
    featureHeadline: {
      color: colors.text,
      fontSize: 22,
      fontWeight: "900",
      letterSpacing: -0.45,
    },
    featureHeadlineWide: { fontSize: 40, letterSpacing: -1.4 },
    featureImage: { flex: 4, margin: 10, minHeight: 116, minWidth: 0 },
    fieldHint: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: -7,
    },
    footerCopy: {
      color: colors.faint,
      fontSize: 11,
      lineHeight: 16,
      marginTop: 18,
      textAlign: "center",
    },
    heroCopyWrap: { marginBottom: 18 },
    heroTitle: {
      color: colors.text,
      fontSize: 30,
      fontWeight: "900",
      letterSpacing: -0.4,
    },
    input: {
      color: colors.text,
      flex: 1,
      fontSize: 16,
      minHeight: 48,
      paddingHorizontal: 14,
      paddingRight: 46,
    },
    inputWrap: {
      backgroundColor: colors.bgElevated,
      borderColor: colors.borderStrong,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      minHeight: 50,
      position: "relative",
    },
    keyboardRoot: { flex: 1 },
    label: { color: colors.text, fontSize: 13, fontWeight: "700" },
    loadingRoot: {
      backgroundColor: colors.bg,
      flex: 1,
      justifyContent: "center",
      padding: 22,
    },
    logo: {
      alignItems: "center",
      backgroundColor: colors.action,
      borderRadius: radius.lg,
      height: 34,
      justifyContent: "center",
      width: 34,
    },
    otpInput: {
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      color: colors.text,
      fontSize: 24,
      fontWeight: "900",
      height: 54,
      letterSpacing: 7,
      paddingHorizontal: 14,
      textAlign: "center",
    },
    resendButton: {
      paddingHorizontal: 6,
      minHeight: 48,
      justifyContent: "center",
    },
    resendRow: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    resendText: { color: colors.primary, fontSize: 12, fontWeight: "900" },
    root: { backgroundColor: colors.bg, flex: 1 },
    pressed: { opacity: 0.74 },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "center",
      padding: layout.gutter,
      paddingVertical: 24,
    },
    stepDot: {
      alignItems: "center",
      backgroundColor: colors.panelStrong,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      height: 28,
      justifyContent: "center",
      width: 28,
    },
    stepDotActive: {
      backgroundColor: colors.action,
      borderColor: colors.primary,
    },
    stepLabel: { color: colors.faint, fontSize: 10, fontWeight: "800" },
    stepLabelActive: { color: colors.primaryStrong },
    stepLine: {
      backgroundColor: colors.border,
      flex: 1,
      height: 2,
      marginBottom: 18,
      marginHorizontal: 8,
    },
    stepLineDone: { backgroundColor: colors.success },
    stepNumber: { color: colors.muted, fontSize: 11, fontWeight: "900" },
    stepNumberActive: { color: colors.white },
    stepRow: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "center",
      marginBottom: 3,
    },
    subtitle: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 5,
    },
    switchAction: { color: colors.primary, fontSize: 13, fontWeight: "900" },
    switchButton: {
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 4,
    },
    switchCopy: { color: colors.muted, fontSize: 13 },
    switchRow: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
      justifyContent: "center",
      marginTop: 2,
    },
    timerText: { color: colors.muted, fontSize: 12 },
    title: {
      color: colors.primaryStrong,
      fontSize: 17,
      fontWeight: "900",
      letterSpacing: -0.45,
    },
    verifyCopy: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 4,
      textAlign: "center",
    },
    verifyIcon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 42,
      justifyContent: "center",
      marginBottom: 9,
      width: 42,
    },
    verifyIntro: { alignItems: "center" },
    verifyTitle: { color: colors.text, fontSize: 16, fontWeight: "900" },
  }),
);
