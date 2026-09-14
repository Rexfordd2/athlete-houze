"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { SchoolQueue } from "./SchoolQueue";
import { MessageComposer } from "./MessageComposer";
import { MessageCoachPanel } from "./MessageCoachPanel";
import { DraftTriggerInbox } from "./DraftTriggerInbox";
import { useMessageStudio } from "./useMessageStudio";

const MOBILE_STEPS = [
  { id: "school", label: "School" },
  { id: "fit", label: "Fit" },
  { id: "proof", label: "Proof" },
  { id: "compose", label: "Write" },
  { id: "ai", label: "Coach" },
  { id: "review", label: "Review" },
  { id: "copy", label: "Copy" },
] as const;

type MobileStep = (typeof MOBILE_STEPS)[number]["id"];

interface MessageStudioProps {
  sessionId: string;
  initialTargetId?: string | null;
}

export function MessageStudio({ sessionId, initialTargetId = null }: MessageStudioProps) {
  const studio = useMessageStudio(sessionId, { initialTargetId });
  const [mobileStep, setMobileStep] = useState<MobileStep>("school");

  function handleSelectSchool(targetId: string) {
    void studio.selectSchool(targetId);
    setMobileStep("compose");
  }

  return (
    <div className="space-y-4">
      <DraftTriggerInbox sessionId={sessionId} />
      {studio.queueError ? (
        <p className="text-sm text-red-300">{studio.queueError}</p>
      ) : null}

      {/* Mobile stepped flow */}
      <div className="space-y-3 lg:hidden">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {MOBILE_STEPS.map((step) => (
            <button
              key={step.id}
              type="button"
              onClick={() => setMobileStep(step.id)}
              className={cn(
                "min-h-11 shrink-0 rounded-sm px-3 text-[10px] font-hud uppercase tracking-wider transition",
                mobileStep === step.id
                  ? "bg-gold/20 text-gold"
                  : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
              )}
            >
              {step.label}
            </button>
          ))}
        </div>

        {mobileStep === "school" ? (
          <SchoolQueue
            items={studio.queue}
            selectedTargetId={studio.selectedTargetId}
            search={studio.search}
            statusFilter={studio.statusFilter}
            loading={studio.queueLoading}
            onSearchChange={studio.setSearch}
            onFilterChange={studio.setStatusFilter}
            onSelect={handleSelectSchool}
          />
        ) : null}

        {mobileStep === "fit" || mobileStep === "proof" || mobileStep === "ai" ? (
          <MessageCoachPanel studio={studio} />
        ) : null}

        {mobileStep === "compose" || mobileStep === "review" || mobileStep === "copy" ? (
          <MessageComposer
            studio={studio}
            onReloadConflict={() => void studio.reloadAfterConflict()}
          />
        ) : null}

        <div className="flex justify-between gap-2">
          <button
            type="button"
            className="min-h-11 rounded-sm border border-white/15 bg-white/5 px-4 text-sm text-white"
            onClick={() => {
              const idx = MOBILE_STEPS.findIndex((s) => s.id === mobileStep);
              if (idx > 0) setMobileStep(MOBILE_STEPS[idx - 1]!.id);
            }}
          >
            Back
          </button>
          <button
            type="button"
            className="min-h-11 rounded-sm bg-gold/20 px-4 text-sm font-medium text-gold"
            onClick={() => {
              const idx = MOBILE_STEPS.findIndex((s) => s.id === mobileStep);
              if (idx < MOBILE_STEPS.length - 1) {
                setMobileStep(MOBILE_STEPS[idx + 1]!.id);
              }
            }}
          >
            Next
          </button>
        </div>
      </div>

      {/* Desktop 3-region layout */}
      <div className="hidden gap-4 lg:grid lg:grid-cols-[minmax(240px,280px)_minmax(0,1fr)_minmax(260px,320px)] lg:items-start">
        <div className="sticky top-4 max-h-[calc(100vh-6rem)] overflow-hidden">
          <SchoolQueue
            items={studio.queue}
            selectedTargetId={studio.selectedTargetId}
            search={studio.search}
            statusFilter={studio.statusFilter}
            loading={studio.queueLoading}
            onSearchChange={studio.setSearch}
            onFilterChange={studio.setStatusFilter}
            onSelect={(id) => void studio.selectSchool(id)}
          />
        </div>
        <MessageComposer
          studio={studio}
          onReloadConflict={() => void studio.reloadAfterConflict()}
        />
        <div className="sticky top-4 max-h-[calc(100vh-6rem)] overflow-y-auto">
          <MessageCoachPanel studio={studio} />
        </div>
      </div>
    </div>
  );
}
