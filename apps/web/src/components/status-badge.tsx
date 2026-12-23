import type { MeetingStatus } from "@dictai/api-client";
import { Badge } from "@dictai/ui/components/badge";
import { CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { isProcessing, STATUS_LABEL } from "@/lib/format";

export function StatusBadge({ status }: { status: MeetingStatus }) {
  return (
    <Badge variant={status === "failed" ? "destructive" : "outline"} className="gap-1 px-1.5">
      {status === "ready" ? (
        <CircleCheck className="fill-green-500 text-background dark:fill-green-400" />
      ) : status === "failed" ? (
        <CircleAlert />
      ) : isProcessing(status) ? (
        <Loader2 className="animate-spin" />
      ) : null}
      {STATUS_LABEL[status]}
    </Badge>
  );
}
