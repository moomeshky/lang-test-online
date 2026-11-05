"use client";

import React from "react";
import ExamTaskBar, { parseTaskDisplay, type ExamTaskItem, type ExamTaskBarProps } from "./ExamTaskBar";

export { parseTaskDisplay, ExamTaskBar };
export type TaskItemDef = ExamTaskItem;

export interface TaskSelectorBarProps {
  tasks: TaskItemDef[];
  activeTask: string;
  basePath?: string;
  onSelect?: (taskCode: string) => void;
  questionCounts?: Record<string, number>;
  loading?: boolean;
  className?: string;
}

/**
 * TaskSelectorBar: Powered by the centralized ExamTaskBar primitive.
 */
export default function TaskSelectorBar({
  tasks,
  activeTask,
  basePath,
  onSelect,
  questionCounts,
  loading,
  className,
}: TaskSelectorBarProps) {
  return (
    <ExamTaskBar
      items={tasks}
      activeId={activeTask}
      basePath={basePath}
      onSelect={onSelect}
      counts={questionCounts}
      loading={loading}
      className={className}
    />
  );
}
