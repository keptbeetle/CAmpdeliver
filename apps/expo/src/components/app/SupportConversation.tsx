import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { MessageThread } from "~/components/app/MessageThread";
import { AppButton, EmptyState, LoadingState } from "~/components/app/ui";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";

export function SupportConversation({
  studentId,
  name,
  draft,
  onDraft,
}: {
  studentId?: string;
  name?: string;
  draft?: string;
  onDraft?: (value: string) => void;
}) {
  const { session } = useAuthSession();
  const router = useRouter();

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
    <>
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
          <MessageThread
            thread={"support:" + (studentId ?? userId)}
            userId={userId}
            rows={history.data}
            error={history.isError}
            peer={studentId ? (name ?? "Student") : "Admin team"}
            initialDraft={draft}
            onDraft={onDraft}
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
              })
            }
          />
        </>
      )}
    </>
  );
}
