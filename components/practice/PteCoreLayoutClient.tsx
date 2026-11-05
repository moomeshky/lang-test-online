"use client";

import React, { ReactNode } from "react";

/**
 * PTE Core layout client wrapper.
 * Hardcoded outer Pearson simulator headers and static countdown footers have been
 * completely removed to prevent overlay leaks into French/CELPIP exam modules and dashboards.
 * Individual task runners manage their own authentic timers, audio controls, and interfaces.
 */
export default function PteCoreLayoutClient({ children }: { children: ReactNode }) {
    return <>{children}</>;
}
