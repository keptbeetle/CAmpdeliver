import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { usageRules } from "@acme/api/campus-rules";

import {
  AccountScroll,
  Disclosure,
  useAccountStyles,
} from "~/components/app/AccountPanels";
import { HelpFrame } from "~/components/app/HelpFrame";
import { Text } from "~/components/app/Typography";
import { AppButton } from "~/components/app/ui";

export default function Rules() {
  const { styles, colors } = useAccountStyles();
  const [open, setOpen] = useState<string | null>(usageRules[0][0]);
  const router = useRouter();
  return (
    <HelpFrame
      title="Campus rules"
      subtitle="Ordering and delivering at IIITDMJ"
    >
      <AccountScroll>
        <View style={styles.hero}>
          <Feather
            name="book-open"
            size={28}
            color={colors.primary}
            aria-hidden
          />
          <View style={styles.flex}>
            <Text style={styles.title}>Before you order</Text>
            <Text style={styles.copy}>
              A fellow student pays the canteen first. Stay reachable and have
              cash ready at handover.
            </Text>
          </View>
        </View>
        {usageRules.map(([title, copy]) => (
          <Disclosure
            key={title}
            title={title}
            open={open === title}
            toggle={() => setOpen(open === title ? null : title)}
          >
            <Text selectable style={styles.copy}>
              {copy}
            </Text>
          </Disclosure>
        ))}
        <AppButton
          tone="secondary"
          label="Privacy notice"
          icon="shield"
          onPress={() => router.navigate("/privacy" as never)}
        />
        <AppButton
          label="Student support"
          icon="message-circle"
          onPress={() => router.push("/support?tab=chat" as never)}
        />
      </AccountScroll>
    </HelpFrame>
  );
}
