import React, { useCallback, useRef, useState } from 'react';
import type { HarnessLaunchView } from '@shared/protocol';
import { EFFORT_LEVELS } from '@shared/harness/effort-levels';
import { ModelSearchInput } from '../shared/model-search/ModelSearchInput';
import type { ModelSearchListState } from '../shared/model-search/useModelSearch';
import type { JanusClient } from '../shared/ws/ws';
import { useLaunchDialog } from '../shared/use-launch-dialog';
import type { HarnessLaunchFields } from './harness-launch-command';
import {
  autoApproveSupported, autoResumeSupported, effortSupported, initialFields, keepAliveValid, modelValid, nextFields, roleValid,
} from './harness-launch-selection';
import { useHarnessLaunchActions } from './useHarnessLaunchActions';

type Properties = {
  view: HarnessLaunchView;
  client: JanusClient;
  remembered: HarnessLaunchFields | null;
  onRemember: (fields: HarnessLaunchFields) => void;
};

// The "New harness" launch dialog (opened by typing bare `harness`). A small form over the delivered
// catalog: it enforces the flag constraints by disabling controls that would build an invalid
// command, so Create can only ever submit a valid `harness …` string via the normal command path.
export function HarnessLaunchDialog({ view, client, remembered, onRemember }: Properties) {
  const [fields, setFields] = useState<HarnessLaunchFields>(() => {
    const initial = remembered ?? initialFields(view);
    const withRole = roleValid(view, initial.role) ? initial : { ...initial, role: '' };
    return modelValid(view, withRole.name, withRole.model) ? withRole : { ...withRole, model: '' };
  });
  const [hadRemembered] = useState(() => remembered !== null);

  const models = view.models[fields.name] ?? [];
  const roleChosen = fields.role !== '';
  const autoApproveEnabled = roleChosen || autoApproveSupported(view, fields.name);
  const autoApproveNames = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(view.autoApprove);
  const autoResumeEnabled = roleChosen || autoResumeSupported(view, fields.name);
  const autoResumeNames = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(view.autoResume);
  const mcpEnabled = !fields.offline;
  const effortEnabled = effortSupported(fields.name, fields.model);
  const keepAliveLimitEnabled = fields.keepAlive.trim() !== '';

  const listState = useRef<ModelSearchListState>({ open: false, highlighted: false });
  const onListChange = useCallback((state: ModelSearchListState) => { listState.current = state; }, []);
  const yieldsKey = useCallback((event: KeyboardEvent) => {
    const state = listState.current;
    return state.open && (event.key === 'Escape' || (event.key === 'Enter' && state.highlighted));
  }, []);

  function update(patch: Partial<HarnessLaunchFields>) {
    const next = nextFields(fields, patch, view);
    setFields(next);
    onRemember(modelValid(view, next.name, next.model) ? next : { ...next, model: '' });
  }

  const modelText = fields.model.trim();
  const canCreate = modelValid(view, fields.name, modelText) && roleValid(view, fields.role)
    && keepAliveValid(fields.keepAlive, fields.keepAliveLimit);

  const { cancel, create } = useHarnessLaunchActions(client, { ...fields, model: modelText });
  const { dialogRef, submitButtonRef } = useLaunchDialog(cancel, create, canCreate, hadRemembered, yieldsKey);

  return (
    <div className="modal-backdrop">
      <div ref={dialogRef} className="modal harness-launch" role="dialog" aria-modal="true" tabIndex={-1} data-doc-shot="harness-launch-dialog">
        <div className="modal-title">New harness</div>
        <div className="harness-launch-form">
          <label>Role
            <select
              value={fields.role}
              disabled={view.launchableRoleNames.length === 0}
              onChange={(e) => update({ role: e.target.value })}
            >
              <option value="">(none)</option>
              {view.launchableRoleNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>Harness
            <select value={fields.name} disabled={roleChosen} onChange={(e) => update({ name: e.target.value })}>
              {view.names.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>Label
            <input type="text" value={fields.label} placeholder="(optional)" onChange={(e) => update({ label: e.target.value })} />
          </label>
          <label className="harness-launch-check">
            <input type="checkbox" checked={fields.workspace} onChange={(e) => update({ workspace: e.target.checked })} />
            Workspace (-w)
          </label>
          <label className="harness-launch-check">
            <input type="checkbox" checked={fields.offline} onChange={(e) => update({ offline: e.target.checked })} />
            Offline (--offline)
          </label>
          <label className="harness-launch-check">
            <input type="checkbox" checked={fields.browser} onChange={(e) => update({ browser: e.target.checked })} />
            E2E browser (-b)
          </label>
          <label className={`harness-launch-check${mcpEnabled ? '' : ' disabled'}`}>
            <input
              type="checkbox"
              checked={fields.mcp}
              disabled={!mcpEnabled}
              onChange={(e) => update({ mcp: e.target.checked })}
            />
            MCP server (--no-mcp to disable)
          </label>
          <label className={`harness-launch-check${fields.mcp ? '' : ' disabled'}`}>
            <input
              type="checkbox"
              checked={fields.memory}
              disabled={!fields.mcp}
              onChange={(e) => update({ memory: e.target.checked })}
            />
            Memory (--no-memory to disable)
          </label>
          <label className={`harness-launch-check${autoApproveEnabled ? '' : ' disabled'}`}>
            <input
              type="checkbox"
              checked={fields.autoApprove}
              disabled={!autoApproveEnabled}
              onChange={(e) => update({ autoApprove: e.target.checked })}
            />
            Auto-approve (-y){roleChosen ? '' : ` — ${autoApproveNames} only`}
          </label>
          <label className={`harness-launch-check${autoResumeEnabled ? '' : ' disabled'}`}>
            <input
              type="checkbox"
              checked={fields.autoResume}
              disabled={!autoResumeEnabled}
              onChange={(e) => update({ autoResume: e.target.checked })}
            />
            Auto-resume (--auto-resume){roleChosen ? '' : ` — ${autoResumeNames} only`}
          </label>
          <label>Keep-alive (minutes)
            <input
              type="text"
              inputMode="numeric"
              value={fields.keepAlive}
              placeholder="(off)"
              onChange={(e) => update({ keepAlive: e.target.value })}
            />
          </label>
          <label>Keep-alive limit (minutes)
            <input
              type="text"
              inputMode="numeric"
              value={fields.keepAliveLimit}
              placeholder="(unlimited)"
              disabled={!keepAliveLimitEnabled}
              onChange={(e) => update({ keepAliveLimit: e.target.value })}
            />
          </label>
          <label>Model
            <ModelSearchInput
              ids={models}
              roleEntries={view.roleEntries}
              harness={fields.name}
              value={fields.model}
              onChange={(model) => update({ model })}
              placeholder="(default)"
              aria-label="Model"
              disabled={models.length === 0 || roleChosen}
              onListChange={onListChange}
            />
          </label>
          <label>Effort
            <select
              value={fields.effort}
              disabled={!effortEnabled || roleChosen}
              onChange={(e) => update({ effort: e.target.value })}
            >
              <option value="">(default)</option>
              {EFFORT_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </label>
        </div>
        <div className="modal-actions">
          <button ref={submitButtonRef} className="modal-button" disabled={!canCreate} onClick={create}>Create</button>
          <button className="modal-button" onClick={cancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
