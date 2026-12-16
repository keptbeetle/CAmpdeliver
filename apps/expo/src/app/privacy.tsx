import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import {
  AccountScroll,
  Disclosure,
  useAccountStyles,
} from "~/components/app/AccountPanels";
import { HelpFrame } from "~/components/app/HelpFrame";
import { Text } from "~/components/app/Typography";
import { AppButton } from "~/components/app/ui";

const sections = [
  [
    "Account and authentication",
    "CampDeliver uses your name, college email address, phone number and residence to establish your account and coordinate deliveries. Your profile also records your role, alert preferences and any student identifier or profile image on file. Supabase Auth manages sign-in, password authentication and email verification.",
  ],
  [
    "Location and campus eligibility",
    "At registration, your device can check whether you are within the IIITDMJ service area. This optional check takes place on your device. You may register without sharing your location. At checkout, CampDeliver uses location to confirm eligibility and records the delivery point, including its coordinates and any directions you provide. Delivery is limited to a 1 km radius around the campus map centre.",
  ],
  [
    "Quests and background location",
    "CampDeliver uses your position to identify nearby pickups and check whether you may accept a quest. When delivery alerts are enabled, the service can store your most recent availability coordinates and the time of the update.",
    "If you enable nearby alerts and grant the required permissions, Android can continue checking proximity to selected canteens while the app is in the background. You can turn off delivery alerts in Quests or withdraw location access in your device settings. This may prevent nearby alerts, quest acceptance or checkout.",
  ],
  [
    "Delivery tracking and contact",
    "The assigned deliverer receives the information needed to complete the delivery. During an active delivery, CampDeliver can share the deliverer’s position with the buyer through the order’s private tracking channel. Location updates may also be stored with the order. The buyer and assigned deliverer can request one another’s phone number for coordination during eligible active stages.",
    "Completing a delivery ends active tracking for that order. Turning off location access does not erase coordinates already recorded.",
  ],
  [
    "Orders and payments",
    "Order records include the participants, canteen, items, charges, delivery details, status changes and handover verification. Where applicable, payment records include the payment method, UPI reference, verification outcome, refunds and settlement history. Authorised administrators may review these records to resolve disputes or reconcile payments.",
  ],
  [
    "Messages, Bao and reports",
    "Order chat is available to the buyer and assigned deliverer. CampDeliver stores messages for order coordination. Support messages, feedback and reports are shared with the administration team. Feedback is stored with your account in the support conversation so administrators can identify you and reply. A report includes the selected order reference, your account, description, submission time and read status.",
    "Bao matches questions on your device against guides and available menus. Opening Student support does not send your question to an administrator. To share a concern with the support team, use Report or Chat.",
  ],
  [
    "Notifications and device storage",
    "CampDeliver associates a push token with your account to send alerts through Expo and device notification services. Notifications may display order information on your lock screen. You can change permissions and previews in device settings.",
    "The app stores session information, preferences and notification read status on your device. The mobile app uses secure device storage for the sign-in session. Signing out ends the local session. It does not delete your account or order history.",
  ],
  [
    "Service providers and retention",
    "Vercel hosts the application backend. Supabase provides authentication, database and real-time services. Map requests to OpenFreeMap or CARTO may disclose your network address and the area displayed.",
    "Account, order, chat, report and transaction records may remain on the service after a delivery or support conversation ends. The app does not apply a single automatic deletion period to these records. Contact the administration team to request information about retention, access, correction or deletion.",
  ],
] as const;

export default function PrivacyScreen() {
  const router = useRouter();
  const { styles, colors } = useAccountStyles();
  const [open, setOpen] = useState<readonly string[]>([]);
  return (
    <HelpFrame title="Privacy" subtitle="CampDeliver privacy notice">
      <AccountScroll>
        <View style={styles.hero}>
          <Feather name="shield" size={30} color={colors.primary} aria-hidden />
          <View style={styles.flex}>
            <Text style={styles.title}>Your personal information</Text>
            <Text style={styles.muted}>
              How CampDeliver uses and shares information, and how you can
              manage access.
            </Text>
          </View>
        </View>
        {sections.map(([title, ...paragraphs]) => (
          <Disclosure
            key={title}
            title={title}
            open={open.includes(title)}
            toggle={() =>
              setOpen((prev) =>
                prev.includes(title)
                  ? prev.filter((t) => t !== title)
                  : [...prev, title],
              )
            }
          >
            {paragraphs.map((text) => (
              <Text selectable key={text} style={styles.copy}>
                {text}
              </Text>
            ))}
          </Disclosure>
        ))}
        <View style={styles.card}>
          <Text style={styles.label}>Privacy enquiries</Text>
          <Text style={styles.copy}>
            Please describe your request without including a password,
            verification code, payment PIN or handover code.
          </Text>
          <AppButton
            label="Contact administration"
            icon="message-circle"
            tone="secondary"
            onPress={() => router.push("/support?tab=chat" as never)}
          />
        </View>
      </AccountScroll>
    </HelpFrame>
  );
}
