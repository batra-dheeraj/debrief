import {
  deleteMeetingMutation,
  getMeetingOptions,
  getMeetingQueryKey,
  getNotesOptions,
  getNotesQueryKey,
  getRecordingUrlOptions,
  getTranscriptOptions,
  listMeetingsInfiniteQueryKey,
  type Meeting,
  regenerateNotesMutation,
  retryMeetingMutation,
  updateMeetingMutation,
} from "@debrief/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { track } from "@/lib/analytics";
import { noteOpened } from "@/lib/cut-notes";
import { isProcessing } from "@/lib/format";

/** Everything the meeting page loads and changes. It follows the meeting until its notes are ready. */
export function useMeeting(meetingId: string) {
  const queryClient = useQueryClient();
  const path = { path: { id: meetingId } };

  const meeting = useQuery({
    ...getMeetingOptions(path),
    refetchInterval: (q) => (q.state.data && isProcessing(q.state.data.status) ? 3000 : false),
  });
  const m = meeting.data;
  const hasTranscript = !!m && ["structuring", "ready"].includes(m.status);
  const transcript = useQuery({ ...getTranscriptOptions(path), enabled: hasTranscript });
  const notes = useQuery({ ...getNotesOptions(path), enabled: m?.status === "ready" });
  const opened = notes.isSuccess ? meetingId : null;
  useEffect(() => {
    if (!opened) return;
    void track("notes opened");
    noteOpened(opened);
  }, [opened]);
  // Drop notes that are being rewritten, or the old ones would be shown again afterwards.
  const rewriting = m?.status === "structuring";
  useEffect(() => {
    if (rewriting) {
      queryClient.removeQueries({ queryKey: getNotesQueryKey({ path: { id: meetingId } }) });
    }
  }, [rewriting, queryClient, meetingId]);
  const audio = useQuery({
    ...getRecordingUrlOptions(path),
    enabled: !!m && !["recording", "uploading"].includes(m.status),
    staleTime: 30 * 60_000,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: getMeetingQueryKey(path) });
    queryClient.invalidateQueries({ queryKey: listMeetingsInfiniteQueryKey() });
  };
  const update = useMutation({
    ...updateMeetingMutation(),
    onSuccess: () => {
      void track("meeting renamed");
      invalidate();
    },
  });
  const regenerate = useMutation({
    ...regenerateNotesMutation(),
    onSuccess: () => {
      toast.success("Regenerating notes…");
      queryClient.setQueryData<Meeting>(getMeetingQueryKey(path), (old) =>
        old ? { ...old, status: "structuring" } : old,
      );
      invalidate();
    },
  });
  const retry = useMutation({
    ...retryMeetingMutation(),
    onSuccess: () => {
      toast.success("Processing restarted");
      invalidate();
    },
  });
  const remove = useMutation({
    ...deleteMeetingMutation(),
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success("Meeting deleted");
      void track("meeting deleted");
    },
  });

  return { meeting, transcript, notes, audio, hasTranscript, update, regenerate, retry, remove };
}
