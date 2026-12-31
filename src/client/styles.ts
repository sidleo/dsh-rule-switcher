const BASE_CSS = `
.rsw-scope, .rsw-scope * { box-sizing: border-box; }
.rsw-scope { color: var(--dsw-alias-label-primary); }
.rsw-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 28px;
  padding: 4px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
@media (hover: hover) {
  .rsw-btn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1));
    color: var(--dsw-alias-label-primary);
  }
}
.rsw-btn:disabled { opacity: 0.5; cursor: default; }
.rsw-btnPrimary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
@media (hover: hover) {
  .rsw-btnPrimary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
    color: var(--dsw-alias-label-primary-foreground);
  }
}
.rsw-btnDanger { color: var(--dsw-alias-state-error-primary); }
@media (hover: hover) {
  .rsw-btnDanger:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary); }
}
.rsw-btnGhost { border-color: transparent; color: var(--dsw-alias-label-primary); }
.rsw-btnSmall { min-height: 28px; padding: 3px 8px; font-size: 12px; }
.rsw-input, .rsw-textarea, .rsw-select {
  min-height: 30px;
  padding: 5px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
}
.rsw-input { width: 100%; }
.rsw-input:focus-visible, .rsw-textarea:focus-visible, .rsw-select:focus-visible {
  border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, currentColor));
  outline-offset: 1px;
}
.rsw-input:disabled, .rsw-textarea:disabled, .rsw-select:disabled { opacity: 0.6; cursor: default; }
.rsw-textarea { width: 100%; min-height: 96px; resize: vertical; line-height: 1.55; }
.rsw-checkControl { position: relative; display: inline-flex; flex: none; align-items: center; justify-content: center; }
.rsw-check {
  appearance: none;
  box-sizing: border-box;
  flex: none;
  width: 16px;
  height: 16px;
  margin: 0;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-bg-layer-1);
  cursor: pointer;
}
.rsw-check:checked {
  border-color: var(--dsw-alias-button-primary-fill);
  background: var(--dsw-alias-button-primary-fill);
}
.rsw-checkGlyph {
  position: absolute;
  inset: 0;
  margin: auto;
  display: flex;
  width: 12px;
  height: 12px;
  align-items: center;
  justify-content: center;
  visibility: hidden;
  pointer-events: none;
  color: var(--dsw-alias-label-primary-foreground);
}
.rsw-checkGlyph svg { display: block; }
.rsw-check:checked + .rsw-checkGlyph { visibility: visible; }
.rsw-check:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.rsw-check:disabled { cursor: default; }
.rsw-checkControl:has(.rsw-check:disabled) { opacity: 0.5; }
.rsw-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  white-space: nowrap;
}
.rsw-error {
  margin: 0;
  padding: 7px 9px;
  border: 1px solid var(--dsw-alias-state-error-primary);
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.rsw-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.5;
}
.rsw-skeleton {
  background: var(--dsw-alias-bg-layer-2);
  border-radius: var(--dsw-radius-sm, 8px);
  animation: rswPulse 1.4s ease-in-out infinite;
}
@keyframes rswPulse {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .rsw-skeleton { animation: none; }
}
.rsw-visuallyHidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.rsw-btn:focus-visible, .rsw-tab:focus-visible, .rsw-title:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, currentColor));
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .rsw-input, .rsw-textarea, .rsw-select, .rsw-menuInput { font-size: 16px; }
  .rsw-btn, .rsw-btnSmall, .rsw-tab, .rsw-preset, .rsw-menuAction, .rsw-ruleRow, .rsw-ruleChoice, .rsw-chip, .rsw-input, .rsw-select, .rsw-menuInput { min-height: 44px; }
}
`

const SWITCHER_ONLY_CSS = `
.rsw-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 220px;
  height: 28px;
  padding: 0 4px 0 12px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.rsw-chip[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1));
}
@media (hover: hover) {
  .rsw-chip:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1));
  }
}
.rsw-chip:focus-visible {
  box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
}
.rsw-chip:disabled { color: var(--dsw-alias-label-dimmed); cursor: default; }
.rsw-chipFull, .rsw-chipShort {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rsw-chipShort { display: none; }
.rsw-chevron { flex: none; color: var(--dsw-alias-label-caption, var(--dsw-alias-label-secondary)); }
@container (max-width: 620px) {
  .rsw-chipFull { display: none; }
  .rsw-chipShort { display: inline; }
  .rsw-chip { padding: 0 8px; }
}
.rsw-panel {
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  position: fixed;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
  padding: 4px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  background: transparent;
  box-shadow: var(--dsw-elevation-prominent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  outline: none;
  isolation: isolate;
}
body[data-ds-dark-theme] .rsw-panel {
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l3);
}
.rsw-panelMaterial {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  corner-shape: inherit;
  background: var(--dsw-menu-surface-fill);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  pointer-events: none;
}
.rsw-panelBody {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
}
.rsw-panelFoot {
  flex: none;
  display: flex;
  flex-direction: column;
  margin-top: 3px;
  padding-top: 3px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}
.rsw-panel > .rsw-error { flex: none; margin: 0 0 4px; }
.rsw-panelBody > .rsw-banner,
.rsw-panelBody > .rsw-loadError { margin: 4px; }
.rsw-sectionHead {
  padding: 6px 8px;
  font-size: 11px;
  line-height: 15px;
  font-weight: 400;
  color: var(--dsw-alias-label-tertiary);
}
.rsw-separator {
  flex: none;
  height: 0.5px;
  margin: 3px 8px;
  background: var(--dsw-alias-border-l2);
}
.rsw-group + .rsw-group { margin-top: 3px; }
.rsw-groupTitle {
  padding: 4px 7px 2px;
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  color: var(--dsw-alias-label-tertiary);
}
.rsw-preset, .rsw-menuAction, .rsw-ruleRow {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  margin: 0;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}
@media (hover: hover) {
  .rsw-preset:hover:not(:disabled),
  .rsw-menuAction:hover:not(:disabled),
  .rsw-ruleRow:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
.rsw-preset:focus-visible,
.rsw-menuAction:focus-visible {
  background: var(--dsw-alias-interactive-bg-hover);
  outline: none;
}
.rsw-preset:disabled,
.rsw-menuAction:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.rsw-presetName, .rsw-ruleRowTitle {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rsw-presetCount {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-caption);
  white-space: nowrap;
}
.rsw-presetCheck {
  flex: none;
  display: inline-flex;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-label-primary);
  visibility: hidden;
}
.rsw-presetCheck svg { display: block; width: 14px; height: 14px; }
.rsw-preset[aria-pressed='true'] .rsw-presetCheck { visibility: visible; }
.rsw-menuActionIcon {
  flex: none;
  display: inline-flex;
  width: 14px;
  height: 14px;
  color: var(--dsw-alias-menu-icon);
}
.rsw-menuActionIcon svg { display: block; width: 14px; height: 14px; }
.rsw-ruleRow {
  gap: 8px;
  font-weight: 400;
}
.rsw-ruleRow:has(.rsw-check:disabled) { opacity: 0.5; cursor: default; }
.rsw-panelHint {
  padding: 4px 8px 3px;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
}
.rsw-menuInput {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  margin: 0;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  outline: none;
}
.rsw-menuInput::placeholder { color: var(--dsw-alias-label-tertiary); }
.rsw-menuInput:focus { border-color: var(--dsw-alias-state-business-primary); }
.rsw-menuInput:disabled { opacity: 0.5; }
.rsw-saveForm { display: flex; flex-direction: column; gap: 6px; padding: 2px 0 0; }
.rsw-saveActions { display: flex; justify-content: flex-end; gap: 4px; }
.rsw-panelFoot .rsw-btn {
  min-height: 28px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm);
  font-size: 12px;
  line-height: 18px;
}
.rsw-empty {
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--dsw-alias-label-secondary);
}
.rsw-preview {
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  position: fixed;
  z-index: 1101;
  box-sizing: border-box;
  width: 320px;
  max-width: calc(100vw - 24px);
  max-height: min(420px, calc(100vh - 24px));
  overflow: auto;
  overscroll-behavior: contain;
  padding: 12px 16px;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-panel);
  font-size: 13px;
  line-height: 20px;
  opacity: 1;
  transition: opacity 120ms ease;
  position-area: inline-end span-block-end;
  inset-block: 0 8px;
  inset-inline: 8px 8px;
  position-try-fallbacks: flip-inline, --rsw-preview-low, --rsw-preview-low flip-inline, --rsw-preview-below, --rsw-preview-above, --rsw-preview-held;
}
@starting-style {
  .rsw-preview { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .rsw-preview { transition: none; }
}
@position-try --rsw-preview-low {
  position-area: inline-end span-all;
  align-self: end;
}
@position-try --rsw-preview-below {
  position-area: block-end span-inline-end;
  inset: 8px 8px 8px 0;
}
@position-try --rsw-preview-above {
  position-area: block-start span-inline-end;
  inset: 8px 8px 8px 0;
}
@position-try --rsw-preview-held {
  position-area: span-all;
  justify-self: end;
  align-self: end;
}
.rsw-previewTitle {
  margin-bottom: 4px;
  font-weight: 500;
}
.rsw-previewBody {
  white-space: pre-wrap;
  overflow-wrap: break-word;
}
`

const SETTINGS_ONLY_CSS = `
.rsw-settings { display: flex; flex-direction: column; gap: 20px; max-width: 720px; padding-bottom: 16px; font-size: 13px; }
.rsw-head { display: flex; flex-direction: column; gap: 4px; }
.rsw-title { margin: 0; font-size: 18px; font-weight: 500; line-height: 1.4; color: var(--dsw-alias-label-primary); }
.rsw-intro { margin: 0; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.rsw-note { margin: 2px 0 0; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
.rsw-defaultRow {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-alias-bg-layer-2);
}
.rsw-defaultText { flex: 1; min-width: 0; }
.rsw-label { font-size: 13px; font-weight: 500; line-height: 20px; color: var(--dsw-alias-label-primary); }
.rsw-hint { font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.rsw-select { min-width: 180px; max-width: 100%; }
.rsw-tabs { display: flex; align-items: center; gap: 4px; }
.rsw-tab {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 6px 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  cursor: pointer;
}
@media (hover: hover) {
  .rsw-tab:hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1));
    color: var(--dsw-alias-label-primary);
  }
}
.rsw-tab[aria-pressed='true'] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.rsw-tabCount { margin-left: 4px; font-weight: 400; color: var(--dsw-alias-label-secondary); }
.rsw-pane { display: flex; flex-direction: column; gap: 10px; }
.rsw-pane[hidden] { display: none; }
.rsw-listHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.rsw-list { display: flex; flex-direction: column; gap: 10px; }
.rsw-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  border-radius: var(--dsw-radius-xl, 14px);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-2));
}
.rsw-cardHead { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.rsw-cardTitleRow { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; }
.rsw-cardTitle { margin: 0; font-size: 14px; font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
.rsw-cardText { margin: 0; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; overflow-wrap: anywhere; }
.rsw-rulePreview { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; white-space: pre-wrap; }
.rsw-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.rsw-cardFoot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.rsw-group { display: flex; flex-direction: column; gap: 8px; }
.rsw-listGroupTitle { margin: 4px 0 0; font-size: 12px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.rsw-form { display: flex; flex-direction: column; gap: 10px; }
.rsw-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.rsw-fieldLabel { font-size: 12px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.rsw-fieldRow { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
.rsw-fieldRow .rsw-field { flex: 1 1 180px; }
.rsw-ruleChecks {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 240px;
  overflow-y: auto;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-2);
}
.rsw-ruleChoice { display: flex; align-items: center; gap: 8px; padding: 3px 0; font-size: 13px; line-height: 20px; cursor: pointer; }
.rsw-ruleChoiceTitle { min-width: 0; overflow-wrap: anywhere; }
.rsw-choiceGroup { display: flex; flex-direction: column; gap: 2px; }
.rsw-choiceGroup + .rsw-choiceGroup { margin-top: 6px; padding-top: 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
.rsw-choiceGroupLabel { font-size: 11.5px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.rsw-formActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.rsw-emptyState { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 14px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 12px); }
.rsw-emptyTitle { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.rsw-emptyText { font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.rsw-restore { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-top: 4px; }
.rsw-skeletonList { display: flex; flex-direction: column; gap: 10px; }
.rsw-skeletonLine { height: 62px; }
.rsw-loadState { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 32px 16px; color: var(--dsw-alias-label-secondary); text-align: center; font-size: 13px; line-height: 1.6; }
.rsw-loadError { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 14px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-alias-bg-layer-2); }
.rsw-inlineConfirm { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-bg-layer-2); }
.rsw-inlineConfirmText { flex: 1 1 180px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.rsw-inlineConfirm > .rsw-error { flex-basis: 100%; }
@media (max-width: 520px) {
  .rsw-defaultRow { flex-direction: column; align-items: stretch; }
  .rsw-select { width: 100%; }
  .rsw-card { padding: 10px 12px; }
  .rsw-settings { gap: 16px; }
}
`

export const SWITCHER_CSS = BASE_CSS + SWITCHER_ONLY_CSS
export const SETTINGS_CSS = BASE_CSS + SETTINGS_ONLY_CSS

export const BASE_STYLES = BASE_CSS
