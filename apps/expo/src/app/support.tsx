import { useLocalSearchParams } from "expo-router";

import { SupportConversation } from "~/components/app/SupportConversation";

export default function StudentSupport() {
  const { report } = useLocalSearchParams<{ report?: string }>();
  return <SupportConversation key={report} report={report === "1"} />;
}
