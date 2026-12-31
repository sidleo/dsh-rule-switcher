# Rule Switcher

Rule Switcher adds a per-session layer of working rules to DeepSeek Harness. Choose a composable set of instructions in the composer, change it while a conversation is running, and let the active rules enter the system prompt from the next model request.

It keeps your `AGENTS.md` files untouched. Use it for working style decisions that change by task and by stage, such as exploring options, following a brief strictly, or verifying a delivery.

## Features

- Composer chip that shows the current rule state and opens the rule panel.
- Presets as saved rule sets. Choosing a preset copies its current rules into the session.
- Individual checkboxes for every rule, so a session can use any combination.
- **Save as preset** writes the current rule set into the reusable library.
- Settings page with rule and preset management, duplication, inline editing, and a default preset for new sessions.
- Edits to a rule's text reach every live session that has the rule active, on the next model request.
- Active rules are persisted per session and inherited by forks and subagents at creation.
- Chinese and English interface. Built-in rule text is Chinese and fully editable.
- Nine built-in rules and five built-in presets, all editable and restorable.

## Install

From the Web UI, open **Plugins → Add plugin** and install:

```text
@sidleo3/dsh-rule-switcher
```

From the CLI:

```bash
dsh plugin --profile web add @sidleo3/dsh-rule-switcher
```

The Desktop app owns its `desktop` profile. Install through the Plugins page or the app's own CLI there. Run a separate CLI against the desktop profile only if your installation allows it.

Requirements: DeepSeek Harness `^0.4.1-alpha.1`.

## Use

### Switch rules in the composer

The rule chip sits in the composer tool row after the agent preset control.

- With no rules active it shows **Rules**.
- With a rule set that matches a preset it shows the preset name.
- With an ad hoc set it shows the number of active rules, such as **3 rules**.

Open the chip to see every preset and every rule. Use **No rules**, choose a preset, or turn individual rules on and off. The panel states that changes apply on the next request.

**Save as preset** asks for a name and saves the current rule set. Preset names and rule titles must be unique.

### Manage rules and presets

Open **Settings → Rule Switcher**.

- **Default for new sessions** copies the chosen preset into a session when the session first needs a rule selection. Existing sessions keep their own selection.
- **Presets** creates, edits, duplicates, and deletes saved combinations.
- **Rules** creates, edits, duplicates, and deletes rule text. Rules are grouped by category.
- **Restore built-ins** resets built-in rules and presets to their shipped content. Custom rules and presets stay. If a custom name conflicts with a built-in name, rename it first.

Deleting a rule removes it from every preset and from every session selection. Deleting a preset clears it as the new-session default when it held that role. Sessions already using its rules do not change.

## How a session chooses and applies rules

A session stores the rule IDs currently active. Presets are templates, not live references.

1. A session without a stored selection copies the current default preset, or starts with no rules when there is no default.
2. A fork or subagent copies its parent's current selection when it is first resolved, then changes independently.
3. Choosing a preset copies that preset's current rules into the session. Later edits to the preset do not rewrite sessions that already copied it.
4. Editing a rule's title or text changes every session that has that rule active. Deleting a rule removes its ID everywhere.

### Prompt placement

Active rules render into one dedicated system-prompt section named `rule-switcher:active`. It is registered after the deployment persona suffix.

- DSH detects the text change on the next prompt assembly and writes a system update with a replacement notice. Earlier active-rule text remains in history until compaction, and the notice tells the model to use only the latest set.
- An empty set renders nothing. Turning every rule off sends the replacement notice with no rule text.
- Rule text is inserted literally. Template braces such as `{{cwd}}` are not interpolated.
- `AGENTS.md` is still loaded as before. The rules are in the system prompt, so they take precedence over conflicting `AGENTS.md` guidance. Only enable rules whose intent you want to win.
- An agent preset that uses a `complete` system prompt, such as `minimal`, discards ordinary system-prompt sections. Rule Switcher cannot take effect in that session.

## Data and privacy

The rule library, presets, default, and session selections live in the DSH storage domain `rule_switcher`. The plugin stores no data outside the DSH storage backend and does not modify `AGENTS.md` or profile configuration files.

Active rule text becomes part of the session prompt and therefore part of what the configured model receives. Do not put secrets in rules.

The Host half exposes two same-origin routes under `/api/rule-switcher` for the Settings page and composer panel. Both require an authenticated owner peer. The plugin sends no telemetry and makes no external network requests.

## Built-in content

Rules: 发散探索, 严格照做, 先问清楚, 直接推进, 小步验证, 严格自检, 独立判断, 结论先行, 讲解清楚.

Presets: 发散思考, 照做执行, 快速交付, 先问后做, 讲解模式.

The new-session default starts as **None**. All built-in content is editable and can be restored from Settings.

## Known limitations

- A `complete` system prompt hides the rule section. See above.
- Open windows in different tabs or on different devices are not pushed live updates. The switcher and Settings page refresh when opened, when the window regains focus, and after any action in the current page.
- A rule edit while a session is already running applies from the next model step. A request already in flight is not rewritten.
- Conflicting rules can be enabled together. The plugin deliberately does not block a combination.
- The first release has no import or export, slash command, per-workspace default, or conflict analyzer.

## Development

```bash
pnpm install
pnpm check
```

`pnpm check` runs the TypeScript check, unit tests, host and client builds, and the client bundle smoke test.

To install a local build in a Web profile:

```bash
pnpm build
dsh plugin --profile web add link:/absolute/path/to/this/package
```

The Host half owns the storage domain, prompt section, and HTTP routes. The Client half owns the composer chip, the rule panel, and the Settings page.

## License

MIT
