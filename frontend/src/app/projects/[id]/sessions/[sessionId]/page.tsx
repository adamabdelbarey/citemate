"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { SessionChatView } from "@/components/chat/session-chat-view";

function SessionChatRouteInner() {
  const params = useParams<{ id: string; sessionId: string }>();
  return <SessionChatView projectId={params.id} sessionId={params.sessionId} />;
}

export default function SessionChatPage() {
  return (
    <Suspense
      fallback={
        <AppShell fullWidth>
          <div className="min-h-screen bg-[var(--bg)]" />
        </AppShell>
      }
    >
      <SessionChatRouteInner />
    </Suspense>
  );
}
