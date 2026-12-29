<template>
  <div class="playground">
    <dialog
      ref="previewDialog"
      class="preview-dialog"
      :aria-label="labels.preview"
      @close="closePreview"
    />
    <div class="playground-toolbar">
      <div class="card-type-field">
        <span>{{ labels.cardType }}</span>
        <ElSelect
          :model-value="selectedExample.type"
          :options="cardTypeOptions"
          :aria-label="labels.cardType"
          :teleported="false"
          @change="changeCard"
        />
      </div>
      <a v-if="referenceBase" :href="`${referenceBase}${selectedExample.type}.html`">{{ labels.reference }} ↗</a>
    </div>

    <div class="playground-body">
      <div
        ref="previewSlot"
        class="preview-slot"
        :style="{ minHeight: previewExpanded ? `${previewSlotHeight}px` : undefined }"
      >
        <Teleport :to="previewDialog || 'body'" :disabled="!previewExpanded">
          <section class="playground-panel preview-panel" :aria-label="labels.preview">
            <div class="preview-toolbar">
              <div class="preview-options">
                <ElButton
                  v-for="mode in previewModes"
                  :key="mode"
                  :type="previewMode === mode ? 'primary' : ''"
                  :plain="previewMode === mode"
                  :aria-pressed="previewMode === mode"
                  @click="changePreviewMode(mode)"
                >
                  {{ labels[mode] }}
                </ElButton>
              </div>
              <span class="render-status" :class="{ 'is-error': cardError }" role="status">
                {{ cardError ? `${labels.renderError} · ${cardError}` : cardPending ? labels.loading : labels.idle }}
              </span>
              <ElButton
                ref="previewToggle"
                class="preview-toggle"
                :aria-expanded="previewExpanded"
                @click="togglePreview"
              >
                {{ previewExpanded ? labels.exitPreview : labels.expandPreview }}
              </ElButton>
            </div>
            <div
              v-if="finish"
              class="finish-controls"
              :class="{ 'has-parallel': selectedExample.type === 'yugioh' }"
              role="group"
              :aria-label="labels.effects"
            >
              <div v-for="picker in effectPickers" :key="picker.key" class="finish-field">
                <label :for="`${effectId}-${picker.key}`">
                  <ElTooltip
                    v-if="picker.hint"
                    :content="picker.hint"
                    placement="top"
                    :teleported="!previewExpanded"
                  >
                    <span>{{ picker.label }}</span>
                  </ElTooltip>
                  <template v-else>{{ picker.label }}</template>
                </label>
                <ElSelect
                  :id="`${effectId}-${picker.key}`"
                  class="finish-picker"
                  :class="{ 'rarity-picker': picker.key === 'rarity' }"
                  :model-value="finish[picker.key]"
                  :value-key="picker.key === 'rarity' ? 'choice' : undefined"
                  :placeholder="picker.placeholder"
                  :options="picker.options"
                  :aria-label="picker.hint || picker.label"
                  clearable
                  value-on-clear=""
                  :teleported="false"
                  :disabled="!!jsonError"
                  @change="patchData(picker.key === 'rarity' ? rarityPatch($event?.choice) : { [picker.key]: $event })"
                />
              </div>
              <div class="light-control">
                <label :for="`${effectId}-light`">{{ labels.animate.label }}</label>
                <ElTooltip
                  :content="labels.animate.hint"
                  placement="top"
                  :teleported="!previewExpanded"
                  :popper-style="{ maxWidth: 'min(280px, 85vw)' }"
                >
                  <ElSwitch
                    :id="`${effectId}-light`"
                    :model-value="finish.animateLight"
                    :aria-label="labels.animate.name"
                    :disabled="!!jsonError"
                    @change="patchData({ animateLight: $event })"
                  />
                </ElTooltip>
              </div>
            </div>
            <div
              v-if="fieldCenter"
              class="finish-controls center-controls"
              role="group"
              :aria-label="labels.cardTypes['field-center']"
            >
              <label v-for="picker in centerPickers" :key="picker.key" class="center-picker">
                <span>{{ labels.center[picker.key] }}</span>
                <ElSelect
                  :model-value="fieldCenter[picker.key]"
                  :aria-label="labels.center[picker.key]"
                  :options="picker.options"
                  :teleported="false"
                  :disabled="!!jsonError"
                  @change="patchData({ [picker.key]: $event })"
                />
              </label>
              <label class="light-control">
                <ElSwitch
                  :model-value="fieldCenter.renderBackSide"
                  :aria-label="labels.center.back"
                  :disabled="!!jsonError"
                  @change="patchData({ renderBackSide: $event })"
                />
                <span>{{ labels.center.back }}</span>
              </label>
            </div>
            <div
              ref="preview"
              class="preview-surface"
              :class="{ 'is-fit-window': previewMode === 'fit' }"
              tabindex="0"
              :aria-label="labels.preview"
            >
              <div class="preview-content">
                <div ref="card" class="preview-card" :style="{ zoom: previewScale }" />
              </div>
            </div>
          </section>
        </Teleport>
      </div>

      <section class="playground-panel data-panel" :aria-label="labels.json">
        <h2>{{ labels.json }}</h2>
        <JsonEditorVue
          :key="editorRevision"
          :model-value="jsonData"
          mode="text"
          :debounce="0"
          :main-menu-bar="false"
          :status-bar="false"
          class="playground-editor"
          @update:model-value="updateJson"
        />
        <p v-if="jsonError" class="editor-status is-error" role="status">{{ jsonError }}</p>
        <p v-if="exportError" class="editor-status is-error" role="alert">{{ exportError }}</p>
        <p v-if="copyStatus" class="editor-status" role="status">{{ copyStatus }}</p>
        <div class="editor-toolbar">
          <ElButton @click="copyJson">{{ labels.copy }}</ElButton>
          <ElButton @click="changeCard(selectedExample.id)">{{ labels.reset }}</ElButton>
          <ElButton
            class="export-button"
            type="primary"
            :loading="exporting"
            :disabled="!cardInstance || !!jsonError || exporting"
            @click="exportImage"
          >
            {{ exporting ? labels.exporting : labels.export }}
          </ElButton>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ElButton, ElSelect, ElSwitch, ElTooltip } from 'element-plus';
import 'element-plus/es/components/button/style/css';
import 'element-plus/es/components/select/style/css';
import 'element-plus/es/components/switch/style/css';
import 'element-plus/es/components/tooltip/style/css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, triggerRef, useId } from 'vue';
import * as CardConstructors from 'yugioh-card';
import JsonEditorVue from 'json-editor-vue';
import { cardTypes, findExample } from '../assets/demo/examples.js';
import { cardPlaygroundLabels } from './card-playground-labels.js';
import { applyControl, finishPickers, rarityPatch, rarityValue, selectedRarity, stampChoices, surfaceData } from './card-playground-rarity.js';

const props = defineProps({
  locale: { type: String, default: 'zh-CN' },
  resourcePath: { type: String, required: true },
  initialExample: { type: String, default: '' },
  referenceBase: { type: String, default: '' },
});

const labels = computed(() => cardPlaygroundLabels[props.locale]);
const options = map => Object.entries(map).map(([value, label]) => ({ value, label }));
const cardTypeOptions = computed(() => options(labels.value.cardTypes));
const selectedExample = shallowRef(findExample(props.initialExample));
const jsonData = ref('');
const jsonError = ref('');
const exportError = ref('');
const copyStatus = ref('');
const editorRevision = ref(0);

const card = ref(null);
const preview = ref(null);
const previewSlot = ref(null);
const previewDialog = ref(null);
const previewToggle = ref(null);
const previewMode = ref('fit');
const previewModes = ['fit', 'actual'];
const previewExpanded = ref(false);
const previewSlotHeight = ref(0);
const previewSize = reactive({ width: 0, height: 0 });
const cardSize = reactive({ width: 0, height: 0 });
const previewScale = computed(() => {
  if (previewMode.value !== 'fit' || !cardSize.width || !cardSize.height) return 1;
  const widthScale = (previewSize.width - 48) / cardSize.width;
  const heightScale = (previewSize.height - 48) / cardSize.height;
  return Math.max(0.01, Math.min(1, widthScale, heightScale));
});

let resizeObserver;
const cardInstance = shallowRef(null);
const effectId = useId();
const effectPickers = computed(() => finishPickers(selectedExample.value.type, props.locale));
const finish = computed(() => {
  const data = cardInstance.value?.data;
  const type = selectedExample.value.type;
  if (!data || !effectPickers.value.length) return null;
  const nameFinish = CardConstructors.resolveNameFinish(data);
  const choice = selectedRarity(type, data.rarity, nameFinish, data.stamp);
  return {
    rarity: rarityValue(choice, data),
    parallel: type === 'yugioh' ? CardConstructors.resolveParallel(data) : '',
    nameFinish,
    stamp: stampChoices.includes(data.stamp) ? data.stamp : '',
    animateLight: data.animateLight,
  };
});
const fieldCenter = computed(() => {
  const data = cardInstance.value?.data;
  return data && selectedExample.value.type === 'field-center' ? { ...data } : null;
});
const centerPickers = computed(() => {
  const { colors, languages, logos } = labels.value.center;
  const palette = CardConstructors.fieldCenterBackgrounds.map(value => ({ value, label: colors[value] }));
  return [
    { key: 'background', options: palette },
    ...(fieldCenter.value?.renderBackSide ? [
      { key: 'centerBackground', options: palette.filter(option => option.value !== 'silver') },
      { key: 'backLogo', options: options(logos) },
    ] : [{ key: 'language', options: options(languages) }]),
  ];
});
const cardPending = ref(false);
const cardError = ref('');
const exporting = ref(false);
let observedReady;
let exportRequest;
let inlinePreviewCenter;

const updatePreviewSize = bounds => {
  const surface = preview.value;
  if (!surface) return;
  previewSize.width = bounds?.width ?? surface.clientWidth;
  previewSize.height = bounds?.height ?? surface.clientHeight;
};

const getViewportCenter = surface => {
  const { left, top } = surface.getBoundingClientRect();
  return {
    x: left + surface.clientLeft + surface.clientWidth / 2,
    y: top + surface.clientTop + surface.clientHeight / 2,
  };
};

const getPreviewCenter = () => {
  const bounds = card.value.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  const center = getViewportCenter(preview.value);
  return { x: (center.x - bounds.left) / bounds.width, y: (center.y - bounds.top) / bounds.height };
};

const restorePreviewCenter = position => {
  const surface = preview.value;
  if (!position || !surface || !card.value) return;
  const bounds = card.value.getBoundingClientRect();
  const center = getViewportCenter(surface);
  surface.scrollLeft += bounds.left + bounds.width * position.x - center.x;
  surface.scrollTop += bounds.top + bounds.height * position.y - center.y;
};

const changePreviewMode = async mode => {
  if (previewMode.value === mode) return;
  const position = getPreviewCenter();
  previewMode.value = mode;
  await nextTick();
  updatePreviewSize();
  await nextTick();
  restorePreviewCenter(position);
};

const togglePreview = async () => {
  const dialog = previewDialog.value;
  if (dialog.open) {
    dialog.close();
    return;
  }
  if (previewExpanded.value) return;

  inlinePreviewCenter = getPreviewCenter();
  previewSlotHeight.value = previewSlot.value.getBoundingClientRect().height;
  previewExpanded.value = true;
  await nextTick();
  if (!dialog.isConnected) return;
  dialog.showModal();
  updatePreviewSize();
  await nextTick();
  restorePreviewCenter(inlinePreviewCenter);
  previewToggle.value?.ref?.focus({ preventScroll: true });
};

const closePreview = async () => {
  const position = inlinePreviewCenter;
  inlinePreviewCenter = null;
  previewExpanded.value = false;
  await nextTick();
  updatePreviewSize();
  await nextTick();
  restorePreviewCenter(position);
  previewToggle.value?.ref?.focus({ preventScroll: true });
};

const trackReady = async () => {
  const current = cardInstance.value;
  if (!current) return;
  const ready = current.ready;
  if (ready === observedReady) return;
  observedReady = ready;
  cardPending.value = true;
  cardError.value = '';
  const isCurrent = () => current === cardInstance.value && ready === current.ready && !current.leafer.destroyed;
  try {
    await ready;
  } catch (error) {
    if (isCurrent()) cardError.value = error.message;
  } finally {
    if (isCurrent()) cardPending.value = false;
  }
};

const cancelExport = () => {
  exportRequest = null;
  exporting.value = false;
};

const changeCard = id => {
  cancelExport();
  cardInstance.value?.leafer.destroy(true);
  cardInstance.value = null;
  selectedExample.value = findExample(id);
  jsonData.value = JSON.stringify(selectedExample.value.data, null, 2);
  jsonError.value = '';
  exportError.value = '';
  copyStatus.value = '';
  cardPending.value = false;
  cardError.value = '';
  editorRevision.value++;

  try {
    const { type, data } = selectedExample.value;
    const Card = CardConstructors[cardTypes[type]];
    cardInstance.value = new Card({ view: card.value, resourcePath: props.resourcePath, data });
    void trackReady();
  } catch (error) {
    cardError.value = error.message;
  }
};

const updateJson = value => {
  if (value === jsonData.value) return;
  jsonData.value = value;
  jsonError.value = '';
  exportError.value = '';
  copyStatus.value = '';
  let data;
  try {
    data = JSON.parse(value);
  } catch (error) {
    jsonError.value = `${labels.value.syntaxError} · ${error.message}`;
    return;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    jsonError.value = labels.value.objectError;
    return;
  }
  try {
    cardInstance.value?.setData(surfaceData(selectedExample.value.type, data));
    triggerRef(cardInstance);
    void trackReady();
  } catch (error) {
    cardError.value = error.message;
  }
};

const patchData = patch => {
  if (jsonError.value) return;
  const data = applyControl(selectedExample.value.type, JSON.parse(jsonData.value), patch);
  updateJson(JSON.stringify(data, null, 2));
};

const copyJson = async () => {
  try {
    await navigator.clipboard.writeText(jsonData.value);
    copyStatus.value = labels.value.copied;
  } catch {
    copyStatus.value = labels.value.copyError;
  }
};

const exportImage = async () => {
  const current = cardInstance.value;
  if (!current || exporting.value || jsonError.value) return;
  const request = exportRequest = {};
  exporting.value = true;
  exportError.value = '';
  try {
    await current.ready;
    if (current !== cardInstance.value || current.leafer.destroyed || jsonError.value) return;
    await current.leafer.export(`${selectedExample.value.id}.png`, {
      screenshot: true,
      pixelRatio: devicePixelRatio,
    });
  } catch (error) {
    if (current !== cardInstance.value || current.leafer.destroyed) return;
    exportError.value = `${labels.value.exportError} · ${error.message}`;
  } finally {
    if (request === exportRequest) cancelExport();
  }
};

onMounted(() => {
  resizeObserver = new ResizeObserver(entries => {
    for (const entry of entries) {
      if (entry.target === preview.value) updatePreviewSize(entry.contentRect);
      else {
        cardSize.width = entry.contentRect.width;
        cardSize.height = entry.contentRect.height;
      }
    }
  });
  resizeObserver.observe(preview.value);
  resizeObserver.observe(card.value);
  changeCard(selectedExample.value.id);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  cancelExport();
  cardInstance.value?.leafer.destroy();
  cardInstance.value = null;
  cardPending.value = false;
  cardError.value = '';
});
</script>

<style scoped>
.playground {
  --workbench-border: var(--vp-c-divider, #d8d5cd);
  --workbench-text: var(--vp-c-text-1, #312c25);
  --workbench-muted: var(--vp-c-text-2, #62594f);
  --workbench-surface: var(--vp-c-bg, #fff);
  --workbench-accent: var(--vp-c-brand-1, #79532b);
  --el-color-primary: var(--workbench-accent);
  --el-color-primary-light-3: color-mix(in srgb, var(--workbench-accent) 78%, var(--workbench-surface));
  --el-color-primary-light-5: color-mix(in srgb, var(--workbench-accent) 52%, var(--workbench-surface));
  --el-color-primary-light-7: color-mix(in srgb, var(--workbench-accent) 32%, var(--workbench-surface));
  --el-color-primary-light-8: color-mix(in srgb, var(--workbench-accent) 20%, var(--workbench-surface));
  --el-color-primary-light-9: var(--vp-c-bg-soft, #f5eee5);
  --el-color-primary-dark-2: var(--vp-c-brand-2, #684321);
  --el-bg-color: var(--workbench-surface);
  --el-bg-color-overlay: var(--vp-c-bg-elv, var(--workbench-surface));
  --el-border-color: var(--workbench-border);
  --el-border-color-light: var(--workbench-border);
  --el-text-color-regular: var(--workbench-text);
  --el-text-color-placeholder: var(--workbench-muted);
  color: var(--workbench-text);
}

.playground-toolbar,
.preview-toolbar,
.editor-toolbar,
.preview-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.playground-toolbar {
  align-items: end;
  gap: 12px 18px;
  margin: 16px 0;
}

.card-type-field {
  display: grid;
  gap: 5px;
  flex: 1 1 160px;
  max-width: 240px;
  color: var(--workbench-muted);
  font-size: 13px;
  font-weight: 600;
}

.playground-toolbar a {
  margin: 0 0 8px auto;
  color: var(--workbench-accent);
  font-size: 14px;
  font-weight: 600;
}

.playground a:focus-visible {
  outline: 2px solid var(--workbench-accent);
  outline-offset: 2px;
}

.playground-body {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 16px;
}

.playground-panel {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--workbench-border);
  border-radius: 12px;
  background: var(--workbench-surface);
}

.preview-slot {
  display: flex;
  min-width: 0;
}

.preview-panel {
  flex: 1 1 auto;
  container-type: inline-size;
}

:global(html:has(.preview-dialog[open])) {
  overflow: hidden;
}

.preview-dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  color: var(--workbench-text);
  background: var(--workbench-surface);
}

.preview-dialog .preview-panel {
  height: 100%;
  border: 0;
  border-radius: 0;
}

.preview-dialog .preview-surface {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.preview-surface {
  height: clamp(25rem, 65vh, 46rem);
  overflow: auto;
  overscroll-behavior: contain;
  background-color: var(--card-preview-background, #eeeae1);
  background-image:
    linear-gradient(var(--card-preview-grid, #ded7ca) 1px, transparent 1px),
    linear-gradient(90deg, var(--card-preview-grid, #ded7ca) 1px, transparent 1px);
  background-size: 20px 20px;
}

.preview-surface.is-fit-window {
  overflow: clip;
}

.preview-content {
  display: grid;
  width: max-content;
  min-width: 100%;
  min-height: 100%;
  padding: 24px;
  box-sizing: border-box;
  place-items: center;
}

.preview-card :deep(canvas) {
  display: block;
  filter: drop-shadow(0 13px 24px rgb(35 23 9 / 20%));
}

.preview-surface:focus-visible {
  outline: 2px solid var(--workbench-accent);
  outline-offset: -2px;
}

.preview-toolbar {
  padding: 8px 12px;
  border-bottom: 1px solid var(--workbench-border);
}

.finish-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--workbench-border);
  background: var(--workbench-surface);
  font-size: 13px;
}

.finish-field {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: center;
  gap: 4px 8px;
  flex: 1 1 210px;
  min-width: 0;
  max-width: 300px;
}

.has-parallel {
  display: grid;
  grid-template-columns: repeat(4, max-content minmax(0, 1fr)) auto;
}

.has-parallel .finish-field {
  grid-column: span 2;
  grid-template-columns: subgrid;
  max-width: none;
}

.finish-field label {
  justify-self: end;
}

@container (max-width: 960px) {
  .has-parallel {
    grid-template-columns: repeat(2, max-content minmax(0, 1fr)) auto;
  }

  .has-parallel .light-control {
    grid-area: 1 / -2 / 3 / -1;
  }
}

@container (max-width: 575px) {
  .has-parallel {
    grid-template-columns: repeat(2, max-content minmax(0, 1fr));
  }

  .has-parallel .light-control {
    grid-area: auto / 1 / auto / -1;
  }
}

@container (364px <= width <= 495px) {
  .has-parallel {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .has-parallel .finish-field {
    grid-column: auto;
    grid-template-columns: minmax(0, 1fr);
  }

  .finish-field label {
    justify-self: start;
  }
}

@container (width < 364px) {
  .has-parallel {
    grid-template-columns: max-content minmax(0, 1fr);
  }
}

.center-picker {
  display: grid;
  flex: 1 1 134px;
  min-width: 0;
  gap: 4px;
}

.center-controls {
  align-items: end;
}

.light-control {
  display: flex;
  align-items: center;
  gap: 8px;
}

.preview-toggle {
  margin-inline-start: auto;
}

.editor-toolbar {
  padding: 10px 14px;
}

.preview-options {
  gap: 4px;
}

.preview-options .el-button + .el-button,
.editor-toolbar .el-button + .el-button {
  margin-inline-start: 0;
}

.render-status,
.editor-status {
  font-size: 13px;
  overflow-wrap: anywhere;
}

.render-status {
  color: var(--workbench-muted);
}

.is-error {
  color: var(--vp-c-danger-1, #b63424);
}

.data-panel h2 {
  margin: 0;
  padding: 13px 14px;
  color: var(--workbench-text);
  font-size: 15px;
  font-weight: 650;
}

.playground-editor {
  --jse-main-border: 0;
  --jse-background-color: var(--workbench-surface);
  --jse-text-color: var(--workbench-text);
  --jse-font-size-mono: 13px;
  --jse-font-family-mono: var(--vp-font-family-mono, ui-monospace, monospace);
  --jse-panel-background: var(--vp-c-bg-soft, #f7f5ef);
  flex: 1 1 auto;
  height: clamp(20rem, 57vh, 41rem);
  min-height: 250px;
  overflow: hidden;
  border-block: 1px solid var(--workbench-border);
}

:global(.dark .playground-editor) {
  --jse-theme: dark;
  --jse-delimiter-color: var(--workbench-muted);
  --jse-active-line-background-color: rgb(255 255 255 / 6%);
  --jse-menu-color: var(--workbench-text);
  --jse-key-color: #e4ba8b;
  --jse-value-color-string: #a8d2ad;
  --jse-value-color-number: #eacaa0;
  --jse-value-color-boolean: #b4c2ef;
  --jse-value-color-null: #d5addd;
  --jse-selection-background-color: #403528;
}

.editor-status {
  margin: 8px 14px 0;
}

.editor-toolbar {
  margin-top: auto;
}

.editor-toolbar .el-button.export-button {
  margin-inline-start: auto;
}

:global(.dark .playground .export-button) {
  --el-button-text-color: #221910;
  --el-button-hover-text-color: #221910;
  --el-button-active-text-color: #221910;
}

@media (max-width: 800px) {
  .playground-body {
    grid-template-columns: minmax(0, 1fr);
  }

  .preview-surface {
    height: clamp(19rem, 62vh, 35rem);
  }

  .card-type-field {
    max-width: none;
  }
}

@media (max-width: 420px) {
  .card-type-field {
    flex-basis: 100%;
  }

  .preview-toolbar {
    gap: 6px;
    padding: 6px 8px;
  }

  .preview-toolbar .el-button {
    padding-inline: 8px;
  }

  .render-status {
    order: 1;
    flex-basis: 100%;
  }
}
</style>
