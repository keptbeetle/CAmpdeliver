import { useRef, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  AccountScroll,
  useAccountStyles,
} from "~/components/app/AccountPanels";
import { BaoThumbnail } from "~/components/app/DeliveryArt";
import { HelpFrame } from "~/components/app/HelpFrame";
import { Text, TextInput } from "~/components/app/Typography";
import {
  AppButton,
  EmptyState,
  InlineNotice,
  LoadingState,
} from "~/components/app/ui";
import { trpc } from "~/utils/api";

export default function ProfileScreen() {
  const profile = useQuery({
    ...trpc.auth.getMyProfile.queryOptions(),
    retry: 1,
  });
  return (
    <HelpFrame title="Edit profile" subtitle="Campus account">
      {profile.isPending ? (
        <LoadingState title="Loading profile" />
      ) : !profile.data ? (
        <AccountScroll>
          <EmptyState
            icon="wifi-off"
            title="Profile unavailable"
            copy="Check your connection and try again."
            actionLabel="Retry"
            onAction={() => void profile.refetch()}
          />
        </AccountScroll>
      ) : (
        <ProfileForm key={profile.data.id} profile={profile.data} />
      )}
    </HelpFrame>
  );
}

function ProfileForm({
  profile,
}: {
  profile: {
    id: string;
    name: string;
    hostelName: string | null;
    email: string;
    phoneNumber: string | null;
  };
}) {
  const { styles } = useAccountStyles();
  const router = useRouter();
  const client = useQueryClient();
  const [fields, setFields] = useState({
    name: profile.name,
    hostelName: profile.hostelName ?? "",
  });
  const [touched, setTouched] = useState({ name: false, hostelName: false });
  const [focus, setFocus] = useState("");
  const busy = useRef(false);
  const save = useMutation(
    trpc.auth.updateProfile.mutationOptions({
      retry: false,
      networkMode: "always",
      onSuccess: async (data) => {
        const queryKey = trpc.auth.getMyProfile.queryKey();
        if (client.getQueryData(queryKey)?.id !== data.id) return;
        await client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, data);
        setFields({ name: data.name, hostelName: data.hostelName ?? "" });
      },
    }),
  );
  const clean = {
    name: fields.name.trim(),
    hostelName: fields.hostelName.trim(),
  };
  const changed =
    clean.name !== profile.name ||
    clean.hostelName !== (profile.hostelName ?? "");
  const errors = {
    name:
      clean.name.length < 2 || /\p{Cc}/u.test(clean.name)
        ? "Enter a name of at least two characters."
        : "",
    hostelName:
      !clean.hostelName || /\p{Cc}/u.test(clean.hostelName)
        ? "Enter your hostel or residence."
        : "",
  };
  function submit() {
    if (busy.current || !changed) return;
    setTouched({ name: true, hostelName: true });
    if (errors.name || errors.hostelName) return;
    busy.current = true;
    save.mutate(clean, {
      onSettled: () => {
        busy.current = false;
      },
    });
  }
  return (
    <AccountScroll>
      <View style={styles.hero}>
        <BaoThumbnail pose="wave" size={60} />
        <View style={styles.flex}>
          <Text style={styles.title}>Campus details</Text>
          <Text style={styles.muted}>
            Your residence does not change the drop-off point on existing
            orders.
          </Text>
        </View>
      </View>
      <View style={styles.card}>
        {(["name", "hostelName"] as const).map((key) => {
          const label = key === "name" ? "Full name" : "Hostel or residence";
          const error = touched[key] && errors[key];
          return (
            <View key={key} style={{ gap: 6 }}>
              <Text style={styles.label}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                value={fields[key]}
                editable={!save.isPending}
                maxLength={80}
                autoCapitalize="words"
                onChangeText={(value) => {
                  setFields({ ...fields, [key]: value });
                  if (save.isSuccess || save.isError) save.reset();
                }}
                onFocus={() => setFocus(key)}
                onBlur={() => {
                  setFocus("");
                  setTouched((prev) => ({ ...prev, [key]: true }));
                }}
                style={[
                  styles.field,
                  focus === key && styles.focused,
                  Boolean(error) && styles.invalid,
                ]}
              />
              {error && (
                <Text style={styles.error} accessibilityRole="alert">
                  {error}
                </Text>
              )}
            </View>
          );
        })}
        {save.isError && (
          <InlineNotice
            tone="danger"
            title="Couldn’t confirm changes"
            copy="Check your connection and try again. Your edits are still here."
          />
        )}
        {save.isSuccess && (
          <InlineNotice tone="success" title="Profile updated" />
        )}
        <AppButton
          label="Save changes"
          icon="check"
          loading={save.isPending}
          disabled={!changed}
          onPress={submit}
        />
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Sign-in details</Text>
        <Text style={styles.copy}>{profile.email}</Text>
        <Text style={styles.copy}>
          {profile.phoneNumber ?? "No phone number on file"}
        </Text>
        <Text style={styles.muted}>
          These details identify your account. Contact the admin team if a
          correction is required.
        </Text>
        <AppButton
          compact
          label="Contact admin"
          icon="message-circle"
          tone="secondary"
          onPress={() => router.push("/support?tab=chat" as never)}
        />
      </View>
    </AccountScroll>
  );
}
