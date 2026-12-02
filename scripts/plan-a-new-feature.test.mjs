import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const playbook = readFileSync(new URL('../ai/tasks/feature/plan-a-new-feature.md', import.meta.url), 'utf8');

function section(heading) {
  const [, remainder] = playbook.split(`${heading}\n`, 2);
  const [body] = remainder?.split('\n#', 1) ?? [];
  return body;
}

const questionFormat = section('### Question format');
const preservation = section('#### Preserved-behavior checklist');
const extras = section('#### Scope-extras checklist');

describe('feature planning backlog entries', () => {
  const selection = section('## Step 1 — Pick a feature from the ready backlog');
  const draft = section('### 2d. Write the initial draft');
  const removal = section('### 2k. Remove the entry from the backlog');

  it('chooses the first ready bullet or matches the named feature against ready bullets', () => {
    expect(selection).toContain('take the first top-level bullet under `## ready`');
    expect(selection).toContain('match the argument against the bullet entries under `## ready`');
    expect(selection).toContain('If no entry matches, the named text is itself the feature');
    expect(selection).toContain('No ready features in `./product/backlog/features.md`');
  });

  it('takes the title from the opening bullet and keeps the continuation in its body', () => {
    expect(selection).toContain('title is the text of the opening bullet line after the marker');
    expect(selection).toContain('before the next top-level bullet, the next `## ` heading, or end of file');
    expect(selection).toContain('Indented bullets belong to the description body');
    expect(draft).toContain('derived from the feature title copied in Step 1');
  });

  it('removes only the selected ready bullet and its body after plan promotion', () => {
    expect(removal).toContain('After the plan moves to `ready/`');
    expect(removal).toContain('remove the selected bullet and its description body from `## ready`');
    expect(removal).toContain('using the entry boundaries from Step 1');
    expect(removal).toContain('Leave surrounding blank lines, headings, and other entries byte-for-byte untouched');
    expect(removal).toContain('If the invocation did not match a listed feature, leave the file untouched');
  });
});

describe('feature planning preservation checklist', () => {
  it('gives each candidate its own checkbox and prechecks recommendations', () => {
    expect(questionFormat).toContain('Preserved-behavior and scope-extras questions use checklists.');
    expect(preservation).toContain('as its own checkbox.');
    expect(preservation).toContain('Start recommended behaviors checked and all other candidates unchecked.');
  });

  it('asks the user which safeguards to put in the plan and waits for confirmation', () => {
    expect(preservation).toContain('Which existing behaviors should this plan explicitly protect?');
    expect(preservation).toContain('Checking a behavior adds a safeguard to the plan so it keeps working through the change.');
    expect(preservation).toContain('Wait for the user\'s confirmation.');
    expect(preservation).toContain('each behavior in the confirmed selection.');
  });

  it('offers the same defaults and a way to change or clear them in text', () => {
    expect(questionFormat).toContain('independent checkboxes with the required initial states.');
    expect(questionFormat).toContain('Otherwise, show a Markdown checklist.');
    expect(preservation).toContain('`- [x]` for recommended behaviors and `- [ ]` for the rest');
    expect(preservation).toContain('`defaults`, the names of the behaviors to protect, or `none`');
  });
});

describe('feature planning scope-extras checklist', () => {
  it('asks about optional features using one unchecked checkbox per extra', () => {
    expect(extras).toContain('Which optional features should this plan include?');
    expect(extras).toContain('List each extra as its own checkbox. Start every checkbox unchecked.');
    expect(extras).toContain('including in the final phase');
  });

  it('lets the user select extras or decline all in text', () => {
    expect(questionFormat).toContain('For scope extras, it must also accept an empty selection.');
    expect(extras).toContain('show every extra as `- [ ]`');
    expect(extras).toContain('reply with the names of the extras to include or `none`');
  });

  it('adds only confirmed extras to the plan', () => {
    expect(extras).toContain('Wait for the user\'s confirmation.');
    expect(extras).toContain('Record each checked extra in the draft\'s `Requirements`.');
    expect(extras).toContain('Unchecked extras stay outside the implementation scope.');
    expect(extras).toContain('An empty confirmed selection adds no extras.');
  });
});
