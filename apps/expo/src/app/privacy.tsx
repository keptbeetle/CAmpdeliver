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
    "Signed-in devices and fair use",
    "CampDeliver displays session times and a device or browser label when available. Several sign-ins can belong to the same device. Sign out other sessions in Settings if you do not recognise them.",
    "Paid order history determines your food limit. Order, cancellation and dispute records help resolve problems. We also record the time and category of recent actions to limit repeated submissions. You may contact Student support to request a review.",
  ],
  [
    "Account and authentication",
    "CampDeliver uses your name, college email address, phone number and residence to manage your account and coordinate deliveries. CampDeliver verifies your identity using your password and either your college email address or phone number.",
  ],
  [
    "Location and campus eligibility",
    "At registration, your device can check whether you are within the IIITDMJ service area. This optional check takes place on your device. You may register without sharing your location. With permission, the home screen uses your location to display a nearby landmark. At checkout, CampDeliver checks your current location or the point you select on the map and records the delivery point, including its coordinates and any directions you provide. Delivery is limited to a 1 km radius around the campus map centre.",
  ],
  [
    "Quests and background location",
    "CampDeliver uses your position to identify nearby pickups and check whether you may accept a quest. When delivery alerts are enabled, the service can store your most recent availability coordinates and the time of the update.",
    "If you enable nearby alerts and grant the required permissions, Android can continue checking proximity to selected canteens while the app is in the background. You can turn off delivery alerts in Quests or withdraw location access in your device settings. This may prevent nearby alerts, quest acceptance or automatic location detection at checkout.",
  ],
  [
    "Delivery tracking and contact",
    "The assigned deliverer receives the information needed to complete the delivery. During an active delivery, CampDeliver can share the deliverer’s position with the buyer through the order’s private tracking channel. Location updates may also be stored with the order. The buyer and assigned deliverer can request one another’s phone number for coordination during eligible active stages.",
    "Completing a delivery ends active tracking for that order. Turning off location access does not erase coordinates already recorded.",
  ],
  [
    "Orders and payments",
    "CampDeliver currently accepts only cash on delivery to avoid payment gateway charges.",
    "CampDeliver records the buyer, deliverer, canteen, items, charges, delivery details, order status and handover confirmation. Authorised administrators may review these records to resolve disputes and confirm payments.",
  ],
  [
    "Messages, Bao and reports",
    "CampDeliver stores order messages so the buyer and assigned deliverer can coordinate delivery. The administration team receives support messages, feedback and reports linked to your account. Reports include the order reference, description, submission time and read status.",
    "Bao can answer specific questions about CampDeliver and available dishes.",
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
        <AppButton
          label="Read campus rules"
          icon="book-open"
          tone="secondary"
          onPress={() => router.push("/rules" as never)}
        />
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
