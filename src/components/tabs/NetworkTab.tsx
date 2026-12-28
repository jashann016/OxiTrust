import React from 'react';
import { AgentGraph } from '../AgentGraph';
import type { InspectionReport, PolicyDecision } from '../../engine/types';

interface NetworkTabProps {
  report: InspectionReport;
  decision: PolicyDecision;
}

export function NetworkTab({ report, decision }: NetworkTabProps) {
  return (
  <div className="space-y-4">
    <div>
      <h2 className="text-xl font-extrabold">Agent Network Visualizer</h2>
      <p className="text-xs text-slate-400">
        Interactive risk-colored graph showing delegation paths, local site actions, and external origin boundaries.
      </p>
    </div>
    <AgentGraph
      manifest={report.manifest}
      network={report.network}
      findings={report.findings}
      decision={decision}
    />
  </div>
  );
}
