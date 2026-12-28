import {
  defineDockableList,
  defineIntents,
  noFileOpener,
  type AggregatedScheduleView,
  type TabPluginActivation,
  type TabPluginNotification,
} from '../api/index.js';
import {
  isCancelIntent,
  isClearIntent,
  isFocusOwnerIntent,
  isSchedulesPayload,
  isSystemRowIntent,
  type CancelIntent,
  type ClearIntent,
  type FocusOwnerIntent,
  type ScheduleRow,
  type SchedulesPayload,
  type SystemRowIntent,
} from './shared.js';

// The list is a singleton, so one fixed instance key is the whole of this plugin's tab bookkeeping:
// `openOrFocusTab` reuses the open tab, `updateTab` and `dockTab` address it, and a second
// `schedules` focuses what is already there instead of opening a second list.
const INSTANCE_KEY = 'schedules';
const TAB_TITLE = 'schedules';

function toPayload(rows: readonly AggregatedScheduleView[]): SchedulesPayload {
  const entries: ScheduleRow[] = rows.map((row) => {
    const entry = {
      id: row.id, spec: row.spec, next: row.next, recurring: row.recurring,
      tab: row.tab, command: row.command,
    };
    return row.owner === 'system'
      ? { ...entry, owner: 'system' as const, key: row.key, ...(row.paused && { paused: true as const }) }
      : entry;
  });
  return { entries };
}

function isSchedulesData(
  data: TabPluginNotification['data'],
): data is readonly AggregatedScheduleView[] {
  return Array.isArray(data);
}

// `schedules` opens or focuses the list; `schedules left`/`schedules right` dock it into that
// sidebar; bare `schedules` on a docked list undocks it back to the centre and makes it active,
// which is what `dockTab(…, null)` means. See `defineDockableList` for what that pair of handlers
// does with the argument and the topic.
export function activate(): TabPluginActivation {
  return {
    isPayload: isSchedulesPayload,
    // The rows change with nothing in flight — a schedule fires, or another tab adds one — so the
    // host speaks first and the list redraws from the slice the topic hands it. No title is sent with
    // the update: the name in the tab strip has nothing to do with what the list currently holds.
    ...defineDockableList({
      topic: 'schedules', instanceKey: INSTANCE_KEY, title: TAB_TITLE,
      isData: isSchedulesData, toPayload,
    }),
    intent: defineIntents('schedules', isSchedulesPayload, {
      clear: {
        payload: isClearIntent,
        run: (_tab, payload: ClearIntent, capabilities) => {
          const error = capabilities.topicAction({ topic: 'schedules', action: 'clear', owner: payload.owner });
          if (error) capabilities.rejectRequest(error);
          return null;
        },
      },
      cancel: {
        payload: isCancelIntent,
        run: (_tab, payload: CancelIntent, capabilities) => {
          const error = capabilities.topicAction(payload.owner === 'system'
            ? { topic: 'schedules', action: 'cancel', ...payload }
            : { topic: 'schedules', action: 'cancel', tab: payload.tab, id: payload.id });
          if (error) capabilities.rejectRequest(error);
          return null;
        },
      },
      pause: {
        payload: isSystemRowIntent,
        run: (_tab, payload: SystemRowIntent, capabilities) => {
          const error = capabilities.topicAction({ topic: 'schedules', action: 'pause', ...payload });
          if (error) capabilities.rejectRequest(error);
          return null;
        },
      },
      resume: {
        payload: isSystemRowIntent,
        run: (_tab, payload: SystemRowIntent, capabilities) => {
          const error = capabilities.topicAction({ topic: 'schedules', action: 'resume', ...payload });
          if (error) capabilities.rejectRequest(error);
          return null;
        },
      },
      'focus-owner': {
        payload: isFocusOwnerIntent,
        run: (_tab, payload: FocusOwnerIntent, capabilities) => {
          capabilities.topicAction(payload.owner === 'system'
            ? { topic: 'schedules', action: 'focusOwner', ...payload }
            : { topic: 'schedules', action: 'focusOwner', tab: payload.tab });
          return null;
        },
      },
    }),
    opener: noFileOpener('schedules'),
  };
}
