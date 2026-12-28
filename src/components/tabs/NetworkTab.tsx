import React from 'react';
import { AgentGraph } from '../AgentGraph';
import { TabHeader } from '../TabHeader';
import type { InspectionReport, PolicyDecision } from '../../engine/types';

interface NetworkTabProps {
  report: InspectionReport;
  decision: PolicyDecision;
}

export function NetworkTab({ report, decision }: NetworkTabProps) {
  return (
    <div className="space-y-5">
      <TabHeader
        index="04"
        kicker="Agent Network"
        title={
          <>
            Delegation, <em className="text-stamp">mapped on paper.</em>
          </>
        }
        lede="Interactive risk-colored graph showing delegation paths, local site actions, and external origin boundaries. Click any node to inspect its permissions and findings."
      />
      <div className="fly" style={{ '--d': '140ms', '--fly-y': '42px' } as React.CSSProperties}>
        <AgentGraph
          manifest={report.manifest}
          network={report.network}
          findings={report.findings}
          decision={decision}
        />
      </div>
    </div>
  );
}
