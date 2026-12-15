import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { HelpFrame } from "~/components/app/HelpFrame";
import { MessageThread } from "~/components/app/MessageThread";
import {
  AppButton,
  EmptyState,
  InlineNotice,
  LoadingState,
} from "~/components/app/ui";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";

export function SupportConversation({
  studentId,
  name,
  report = false,
  onBack,
}: {
  studentId?: string;
  name?: string;
  report?: boolean;
  onBack?: () => void;
}) {
  const { session } = useAuthSession();
  const router = useRouter();
  const [reporting, setReporting] = useState(report);
  const [limit, setLimit] = useState(60);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const client = useQueryClient();
  const history = useQuery({
    ...trpc.support.history.queryOptions({ studentId, limit }),
    refetchInterval: focused ? 3500 : false,
    staleTime: 0,
    retry: 1,
    placeholderData: (prev) => prev,
  });
  const send = useMutation(trpc.support.send.mutationOptions());
  const { mutate: markRead, isPending: reading } = useMutation(
    trpc.support.read.mutationOptions({
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: trpc.support.pathKey() });
      },
      retry: 1,
    }),
  );
  const lastRead = useRef("");
  useEffect(() => {
    if (!focused || reading) return;
    const ids =
      history.data
        ?.filter(
          (row) =>
            !row.readAt &&
            (studentId ? row.kind !== "reply" : row.kind === "reply"),
        )
        .map((row) => row.id) ?? [];
    if (ids.length && lastRead.current !== ids.join(",")) {
      lastRead.current = ids.join(",");
      markRead({ ids, studentId });
    }
  }, [history.data, focused, studentId, reading, markRead]);

  const userId = session?.user.id;
  return (
    <HelpFrame
      title={name ?? (reporting ? "Report a problem" : "Message admin")}
      subtitle={
        studentId ? "Student support" : "Private conversation · Admin team"
      }
      onBack={onBack}
    >
      {history.isPending || !userId ? (
        <LoadingState title="Opening support" />
      ) : !history.data ? (
        <View style={{ padding: 18 }}>
          <EmptyState
            icon="wifi-off"
            title="Support couldn’t connect"
            copy="No message has been sent. Check your connection or try again later. Bao’s guides are still available."
            actionLabel="Try again"
            onAction={() => void history.refetch()}
          />
          <AppButton
            tone="quiet"
            label="Ask Bao"
            onPress={() => router.navigate("/help" as never)}
          />
        </View>
      ) : (
        <>
          {reporting && (
            <View style={{ paddingHorizontal: 16, gap: 6 }}>
              <InlineNotice
                icon="flag"
                title="What went wrong?"
                copy="Include the order number if you have one. Don’t include passwords, OTPs or payment details."
              />
              <AppButton
                label="Switch to message"
                tone="quiet"
                compact
                onPress={() => setReporting(false)}
              />
            </View>
          )}
          <MessageThread
            thread={"support:" + (studentId ?? userId)}
            userId={userId}
            rows={history.data}
            error={history.isError}
            peer={studentId ? (name ?? "Student") : "Admin team"}
            report={reporting}
            onSent={() => setReporting(false)}
            more={
              history.data.length === limit && limit < 500
                ? () => setLimit(Math.min(500, limit + 60))
                : undefined
            }
            refresh={() =>
              void client.invalidateQueries({
                queryKey: trpc.support.pathKey(),
              })
            }
            send={(row) =>
              send.mutateAsync({
                studentId,
                id: row.id,
                message: row.message,
                report: row.kind === "report",
              })
            }
          />
        </>
      )}
    </HelpFrame>
  );
}
