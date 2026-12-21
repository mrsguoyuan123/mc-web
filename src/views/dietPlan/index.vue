<template>
  <div v-loading="pageLoading" class="diet-page">
    <div class="page-head">
      <div>
        <h1>饮食六餐管理</h1>
        <p>配置小程序用户首页“饮食六餐”Tab 的文字、图片、视频与启用状态。</p>
      </div>
      <div class="head-actions">
        <el-tag type="success" effect="plain" class="enabled-tag">
          已启用 {{ enabledCount }} / 6 餐
        </el-tag>
        <el-button v-can="'miniapp:diet-six-meals:update'" :loading="resetLoading"
          :disabled="pageLoading || hasUploading || saveLoading" @click="handleReset">
          <el-icon>
            <RefreshLeft />
          </el-icon>
          <span>恢复默认</span>
        </el-button>
        <el-button v-can="'miniapp:diet-six-meals:update'" type="primary" class="save-btn" :loading="saveLoading" :disabled="pageLoading || hasUploading" @click="handleSave">
          <el-icon>
            <Check />
          </el-icon>
          <span>保存配置</span>
        </el-button>
      </div>
    </div>

    <div class="diet-layout">
      <el-card class="editor-card" shadow="never">
        <template #header>
          <div class="card-title">
            <div>
              <h3>六餐内容编辑</h3>
              <p>每个餐次可独立启停，本餐建议每行一条。</p>
            </div>
            <el-tag :type="Number(currentMeal.enabled) === 1 ? 'success' : 'info'" effect="plain">
              {{ Number(currentMeal.enabled) === 1 ? '当前餐次启用中' : '当前餐次已停用' }}
            </el-tag>
          </div>
        </template>

        <el-tabs v-model="activeTab" class="meal-tabs">
          <el-tab-pane v-for="meal in meals" :key="meal.code" :name="meal.code">
            <template #label>
              <span class="tab-label">
                <!-- <span class="tab-dot" :class="{ on: Number(meal.enabled) === 1 }"></span> -->
                {{ meal.name }}
              </span>
            </template>
          </el-tab-pane>
        </el-tabs>

        <el-form v-if="currentMeal.code" label-position="top" class="meal-form">
          <div class="form-switch-row">
            <div>
              <strong>启用此餐次</strong>
              <p>关闭后，小程序端将不展示该餐次内容。</p>
            </div>
            <el-switch v-model="currentMeal.enabled" :active-value="1" :inactive-value="0" inline-prompt 
              />
          </div>

          <div class="form-grid">
            <el-form-item label="餐次名称" required>
              <el-input v-model="currentMeal.name" maxlength="20" show-word-limit placeholder="例如：早餐" />
            </el-form-item>
            <el-form-item label="建议时间" required>
              <el-input v-model="currentMeal.time" maxlength="30" placeholder="例如：07:00-08:00" />
            </el-form-item>
          </div>

          <el-form-item label="本餐标题" required>
            <el-input v-model="currentMeal.title" maxlength="50" show-word-limit placeholder="例如：优质蛋白 + 温和主食" />
          </el-form-item>

          <el-form-item label="核心说明" required>
            <el-input v-model="currentMeal.description" type="textarea" :rows="3" maxlength="200" show-word-limit
              resize="none" placeholder="请输入本餐的核心饮食说明" />
          </el-form-item>

          <el-form-item label="本餐建议（每行一条）" required>
            <el-input v-model="currentMeal.suggestionText" type="textarea" :rows="5" resize="none"
              placeholder="鸡蛋 1 个或无糖豆浆 250ml&#10;软烂粥/面 1 小碗&#10;避免空腹饮用浓茶和咖啡" />
          </el-form-item>

          <el-form-item class="diet-media-form-item">
            <template #label>
              <span>饮食媒体</span>
            </template>
            <div class="media-editor">
              <section v-for="section in MEDIA_SECTIONS" :key="section.type" class="media-type-section">
                <div class="media-section-head">
                  <div class="media-section-title">
                    <el-icon>
                      <Picture v-if="section.type === 'IMAGE'" />
                      <VideoCamera v-else />
                    </el-icon>
                    <strong>本餐{{ section.label }}</strong>
                    <span class="media-count">（{{ getMediaCount(currentMeal, section.type) }}/{{ section.maxCount }}）</span>
                    <em v-if="section.type === 'IMAGE'">至少 1 张</em>
                  </div>
                  <span v-if="getUploadLoading(currentMeal.code, section.type)" class="media-uploading-text">
                    正在上传 {{ getUploadLoading(currentMeal.code, section.type) }} 个文件…
                  </span>
                </div>

                <el-upload v-can="'miniapp:diet-six-meals:update'" drag multiple :accept="section.accept"
                  :show-file-list="false" :disabled="pageLoading || saveLoading || resetLoading"
                  :before-upload="(file) => beforeMediaUpload(file, currentMeal, section.type)"
                  :http-request="(option) => handleMediaUpload(option, currentMeal, section.type)"
                  class="media-uploader">
                  <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
                  <div class="el-upload__text">点击或拖拽添加本地{{ section.label }}</div>
                  <template #tip>
                    <div class="el-upload__tip">{{ section.tip }}</div>
                  </template>
                </el-upload>

                <div class="media-url-line">
                  <el-input v-model="mediaUrlDrafts[section.type]" maxlength="2048" clearable
                    :placeholder="`也可粘贴${section.label}地址，支持 HTTP(S) 或 /files/... 稳定路径`"
                    @keyup.enter="handleAddMediaUrl(currentMeal, section.type)" />
                  <el-button v-can="'miniapp:diet-six-meals:update'"
                    @click="handleAddMediaUrl(currentMeal, section.type)">
                    <el-icon><Plus /></el-icon>
                    <span>添加链接</span>
                  </el-button>
                </div>
              </section>

              <div v-if="currentMeal.media.length" class="media-order-panel">
                <div class="media-order-head">
                  <div>
                    <strong>媒体展示顺序</strong>
                    <span>按下列顺序在小程序中混排展示，保存后生效</span>
                  </div>
                  <el-tag size="small" type="info" effect="plain">共 {{ currentMeal.media.length }} 项</el-tag>
                </div>

                <div class="media-list">
                  <div v-for="(media, index) in currentMeal.media" :key="media._key" class="media-list-item">
                    <div class="media-thumb">
                      <el-image v-if="media.mediaType === 'IMAGE' && resolveFileUrl(media.url)"
                        :src="resolveFileUrl(media.url)" fit="cover">
                        <template #error>
                          <div class="media-thumb-placeholder"><el-icon><Picture /></el-icon></div>
                        </template>
                      </el-image>
                      <div v-else class="media-thumb-placeholder">
                        <el-icon>
                          <VideoCamera v-if="media.mediaType === 'VIDEO'" />
                          <Picture v-else />
                        </el-icon>
                      </div>
                    </div>
                    <div class="media-fields">
                      <div class="media-item-toolbar">
                        <el-select v-model="media.mediaType" size="small" style="width: 96px"
                          :disabled="isMealUploading(currentMeal.code)">
                          <el-option label="图片" value="IMAGE" />
                          <el-option label="视频" value="VIDEO" />
                        </el-select>
                        <span>第 {{ index + 1 }} 项</span>
                      </div>
                      <el-input v-model="media.url" size="small" maxlength="2048" clearable
                        placeholder="媒体地址，支持 HTTP(S) 或 /files/... 稳定路径" />
                    </div>
                    <div class="media-item-actions">
                      <el-button link :disabled="index === 0" title="上移" @click="moveMedia(currentMeal, index, -1)">
                        <el-icon><ArrowUp /></el-icon>
                      </el-button>
                      <el-button link :disabled="index === currentMeal.media.length - 1" title="下移"
                        @click="moveMedia(currentMeal, index, 1)">
                        <el-icon><ArrowDown /></el-icon>
                      </el-button>
                      <el-button type="danger" link title="删除" @click="removeMedia(currentMeal, index)">
                        <el-icon><Delete /></el-icon>
                      </el-button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card class="preview-card" shadow="never">
        <template #header>
          <div class="card-title">
            <div>
              <h3>小程序预览</h3>
              <p>实时展示当前选中餐次的小程序卡片效果。</p>
            </div>
            <el-tag type="primary" effect="plain">{{ currentMeal.name }}</el-tag>
          </div>
        </template>

        <div class="phone-shell">
          <div class="phone-status">
            <span>09:41</span>
            <span class="phone-icons"><i></i><i></i><i></i></span>
          </div>
          <div class="phone-header">
            <div>
              <strong>饮食六餐</strong>
              <p>科学分餐，循序渐进</p>
            </div>
            <el-tag size="small" type="success" effect="dark">小程序</el-tag>
          </div>

          <div class="phone-tabs">
            <span v-for="meal in meals" :key="meal.code" class="phone-tab"
              :class="{ active: meal.code === activeTab, off: Number(meal.enabled) !== 1 }">
              {{ meal.shortName }}
            </span>
          </div>

          <div class="phone-body">
            <div v-if="Number(currentMeal.enabled) !== 1" class="disabled-mask">
              <el-icon>
                <Hide />
              </el-icon>
              <strong>该餐次已停用</strong>
              <span>小程序端不展示此餐次</span>
            </div>

            <div class="meal-meta">
              <el-tag size="small" type="primary" effect="plain">{{ currentMeal.name }}</el-tag>
              <span>{{ currentMeal.time || '建议时间待配置' }}</span>
            </div>

            <div v-if="previewMedia.length" class="phone-media-carousel">
              <button type="button" class="media-carousel-arrow is-prev" title="上一个媒体"
                :disabled="!canScrollPrev" @click="scrollPreviewMedia('prev')">
                <el-icon><ArrowLeft /></el-icon>
              </button>
              <div ref="previewMediaViewportRef" class="phone-media-list" @scroll="updateMediaCarouselState">
                <div v-for="media in previewMedia" :key="media._key" class="phone-media-slide">
                  <div v-if="media.mediaType === 'IMAGE'" class="phone-cover">
                    <el-image v-if="media.previewUrl" :src="media.previewUrl" fit="cover" class="cover-image">
                      <template #error>
                        <div class="cover-placeholder">
                          <el-icon><Picture /></el-icon>
                          <span>图片加载失败</span>
                        </div>
                      </template>
                    </el-image>
                    <div v-else class="cover-placeholder">
                      <el-icon><Picture /></el-icon>
                      <span>图片地址待配置</span>
                    </div>
                  </div>
                  <video v-else-if="media.previewUrl" class="phone-video" :src="media.previewUrl" controls
                    preload="metadata" />
                  <div v-else class="phone-cover">
                    <div class="cover-placeholder">
                      <el-icon><VideoCamera /></el-icon>
                      <span>视频地址待配置</span>
                    </div>
                  </div>
                </div>
              </div>
              <button type="button" class="media-carousel-arrow is-next" title="下一个媒体"
                :disabled="!canScrollNext" @click="scrollPreviewMedia('next')">
                <el-icon><ArrowRight /></el-icon>
              </button>
              <div v-if="previewMedia.length > 1" class="media-carousel-indicator">
                {{ activePreviewMediaIndex + 1 }} / {{ previewMedia.length }}
              </div>
            </div>
            <div v-else class="phone-cover">
              <div class="cover-placeholder">
                <el-icon><Picture /></el-icon>
                <span>暂未配置饮食媒体</span>
              </div>
            </div>

            <div class="phone-content">
              <h4>{{ currentMeal.title || '本餐标题待配置' }}</h4>
              <p class="core-text">{{ currentMeal.description || '核心说明待配置' }}</p>

              <div class="phone-section-title"><span></span>本餐建议</div>
              <ul v-if="previewSuggestions.length" class="suggestion-list">
                <li v-for="(item, index) in previewSuggestions" :key="`${currentMeal.code}-${index}`">
                  <em>{{ index + 1 }}</em>
                  <span>{{ item }}</span>
                </li>
              </ul>
              <el-empty v-else description="暂无建议" :image-size="56" />

            </div>
          </div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { resolveFileUrl, safeParseJson } from '@/utils/index.js'
import {
  getDietSixMeals,
  saveDietSixMeals,
  resetDietSixMeals,
  uploadDietSixMealMedia
} from '../../api/index.js'
const keyMap = {
  BREAKFAST: 'breakfast',
  MORNING_SNACK: 'morningSnack',
  LUNCH: 'lunch',
  AFTERNOON_SNACK: 'afternoonSnack',
  DINNER: 'dinner',
  BEDTIME_SNACK: 'bedtimeSnack'
}

const codeMap = Object.fromEntries(Object.entries(keyMap).map(([code, key]) => [key, code]))

const MEDIA_SECTIONS = [
  {
    type: 'IMAGE',
    label: '图片',
    accept: '.jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp',
    maxCount: 12,
    tip: '支持 JPG / PNG / GIF / WebP，单张不超过 20MB，最多 12 张'
  },
  {
    type: 'VIDEO',
    label: '视频',
    accept: '.mp4,video/mp4',
    maxCount: 6,
    tip: '支持 MP4，单个不超过 20MB，最多 6 段'
  }
]

const MAX_MEDIA_FILE_SIZE = 20 * 1024 * 1024
let mediaKeySeed = 0

function createMediaItem(mediaType = 'IMAGE', url = '') {
  mediaKeySeed += 1
  return {
    _key: `diet-media-${Date.now()}-${mediaKeySeed}`,
    mediaType,
    url
  }
}

const MEAL_TYPES = [
  {
    code: 'BREAKFAST',
    name: '早餐',
    shortName: '早餐',
    time: '07:00-08:00',
    title: '优质蛋白 + 温和主食',
    description: '术后早餐以易消化、少刺激为主，优先补充鸡蛋、牛奶或豆制品。',
    suggestions: ['鸡蛋 1 个或无糖豆浆 250ml', '软烂粥/面 1 小碗', '避免空腹饮用浓茶和咖啡']
  },
  {
    code: 'MORNING_SNACK',
    name: '上午加餐',
    shortName: '加餐',
    time: '10:00-10:30',
    title: '轻量补充，缓解饥饿',
    description: '上午加餐控制份量，选择低糖、易消化的营养食物，避免影响午餐。',
    suggestions: ['无糖酸奶 100-150ml', '香蕉半根或苹果半个', '少量原味坚果，避免盐焗口味']
  },
  {
    code: 'LUNCH',
    name: '午餐',
    shortName: '午餐',
    time: '12:00-13:00',
    title: '均衡主食 + 优质蛋白',
    description: '午餐保证能量和蛋白质摄入，菜品清淡少油，主食粗细搭配。',
    suggestions: ['瘦肉、鱼虾或豆腐任选一份', '软烂米饭 1 小碗', '绿叶蔬菜 1 盘，少油烹调']
  },
  {
    code: 'AFTERNOON_SNACK',
    name: '下午加餐',
    shortName: '加餐',
    time: '15:00-16:00',
    title: '少量多样，稳定能量',
    description: '下午加餐以补水和轻营养为主，避免甜饮料、油炸食品和生冷食物。',
    suggestions: ['温牛奶或营养奶 200ml', '蒸南瓜或红薯一小块', '小口慢吃，餐后适当休息']
  },
  {
    code: 'DINNER',
    name: '晚餐',
    shortName: '晚餐',
    time: '18:00-19:00',
    title: '清淡易消化，避免过饱',
    description: '晚餐宜早吃、少吃，减少肠胃负担，睡前保持舒适状态。',
    suggestions: ['软烂面条、粥或米饭适量', '鱼肉或鸡肉一份', '晚餐七分饱，避免辛辣刺激']
  },
  {
    code: 'BEDTIME_SNACK',
    name: '睡前加餐',
    shortName: '睡前',
    time: '20:30-21:30',
    title: '睡前少量，温和助恢复',
    description: '睡前加餐以不增加胃肠负担为前提，选择温热、少量、易消化食物。',
    suggestions: ['温牛奶 150-200ml', '藕粉或米糊一小碗', '与睡眠时间至少间隔 30 分钟']
  }
]
const pageLoading = ref(false)
const saveLoading = ref(false)
const resetLoading = ref(false)
const activeTab = ref('BREAKFAST')
const meals = ref(createDefaultMeals())
const uploadLoadingMap = ref({})
const mediaUrlDrafts = ref({ IMAGE: '', VIDEO: '' })

const currentMeal = computed(
  () => meals.value.find((item) => item.code === activeTab.value) || meals.value[0] || {}
)
const enabledCount = computed(() => meals.value.filter((item) => Number(item.enabled) === 1).length)
const previewSuggestions = computed(() =>
  String(currentMeal.value.suggestionText || '')
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
)
const previewMedia = computed(() =>
  (currentMeal.value.media || []).map((media) => ({
    ...media,
    previewUrl: resolveFileUrl(media.url)
  }))
)
const previewMediaViewportRef = ref(null)
const canScrollPrev = ref(false)
const canScrollNext = ref(false)
const activePreviewMediaIndex = ref(0)
let previewMediaResizeObserver = null

function updateMediaCarouselState() {
  const viewport = previewMediaViewportRef.value
  if (!viewport) {
    canScrollPrev.value = false
    canScrollNext.value = false
    activePreviewMediaIndex.value = 0
    return
  }

  const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
  canScrollPrev.value = viewport.scrollLeft > 2
  canScrollNext.value = viewport.scrollLeft < maxScrollLeft - 2

  const slides = Array.from(viewport.children)
  if (!slides.length) {
    activePreviewMediaIndex.value = 0
    return
  }

  const viewportLeft = viewport.getBoundingClientRect().left
  let nearestIndex = 0
  let nearestDistance = Number.POSITIVE_INFINITY
  slides.forEach((slide, index) => {
    const distance = Math.abs(slide.getBoundingClientRect().left - viewportLeft)
    if (distance < nearestDistance) {
      nearestDistance = distance
      nearestIndex = index
    }
  })
  activePreviewMediaIndex.value = nearestIndex
}

function scrollPreviewMedia(direction) {
  const viewport = previewMediaViewportRef.value
  const slide = viewport?.querySelector('.phone-media-slide')
  if (!viewport || !slide) return

  const columnGap = Number.parseFloat(window.getComputedStyle(viewport).columnGap) || 0
  const scrollDistance = slide.getBoundingClientRect().width + columnGap
  viewport.scrollBy({
    left: direction === 'prev' ? -scrollDistance : scrollDistance,
    behavior: 'smooth'
  })
}

async function resetPreviewMediaCarousel() {
  await nextTick()
  const viewport = previewMediaViewportRef.value
  if (viewport) viewport.scrollLeft = 0
  activePreviewMediaIndex.value = 0

  if (typeof ResizeObserver !== 'undefined') {
    if (!previewMediaResizeObserver) {
      previewMediaResizeObserver = new ResizeObserver(updateMediaCarouselState)
    }
    previewMediaResizeObserver.disconnect()
    if (viewport) previewMediaResizeObserver.observe(viewport)
  }
  updateMediaCarouselState()
}

watch(
  () => [activeTab.value, previewMedia.value.map((media) => media._key).join('|')],
  resetPreviewMediaCarousel,
  { flush: 'post' }
)

const hasUploading = computed(() =>
  Object.values(uploadLoadingMap.value).some((count) => Number(count) > 0)
)

function createDefaultMeal(config, index) {
  return {
    id: '',
    code: config.code,
    key: keyMap[config.code],
    name: config.name,
    shortName: config.shortName,
    enabled: 1,
    time: config.time,
    title: config.title,
    description: config.description,
    suggestionText: config.suggestions.join('\n'),
    media: [],
    sortNo: index + 1
  }
}

function createDefaultMeals() {
  return MEAL_TYPES.map((item, index) => createDefaultMeal(item, index))
}

function pickValue(source, keys, fallback = '') {
  for (const key of keys) {
    const value = source?.[key]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return fallback
}

function normalizeEnabled(value) {
  if (value === undefined || value === null || value === '') return 1
  if (typeof value === 'boolean') return value ? 1 : 0
  const text = String(value).toUpperCase()
  return ['0', 'FALSE', 'OFF', 'DISABLED', 'STOPPED', 'ARCHIVED'].includes(text) ? 0 : 1
}

function normalizeSuggestions(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof value === 'string') {
    const parsed = safeParseJson(value, null)
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean)
    }
    return value
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function normalizeMediaType(value, url = '') {
  const type = String(value || '').toUpperCase()
  if (type === 'IMAGE' || type === 'VIDEO') return type
  if (type.includes('VIDEO')) return 'VIDEO'
  if (type.includes('IMAGE') || type.includes('PICTURE') || type.includes('PHOTO')) return 'IMAGE'
  return /\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(String(url)) ? 'VIDEO' : 'IMAGE'
}

function normalizeMediaList(source) {
  if (Array.isArray(source.media)) {
    return source.media.map((item) => {
      if (typeof item === 'string') {
        return createMediaItem(normalizeMediaType('', item), item)
      }
      const url = pickValue(
        item,
        ['url', 'mediaUrl', 'fileUrl', 'imageUrl', 'videoUrl', 'path'],
        ''
      )
      return createMediaItem(normalizeMediaType(item?.mediaType || item?.type, url), url)
    })
  }

  const legacyMedia = []
  const imageUrl = pickValue(source, ['imageUrl', 'image', 'coverUrl', 'picUrl', 'pictureUrl'], '')
  const videoUrl = pickValue(source, ['videoUrl', 'video', 'mediaUrl', 'videoLink'], '')
  if (imageUrl) legacyMedia.push(createMediaItem('IMAGE', imageUrl))
  if (videoUrl) legacyMedia.push(createMediaItem('VIDEO', videoUrl))
  return legacyMedia
}

function extractMealList(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.meals)) return response.meals
  if (Array.isArray(response?.list)) return response.list
  if (Array.isArray(response?.records)) return response.records
  if (Array.isArray(response?.items)) return response.items
  if (Array.isArray(response?.rows)) return response.rows
  if (Array.isArray(response?.data)) return response.data
  if (response?.config) return extractMealList(response.config)
  if (response?.result) return extractMealList(response.result)
  return []
}

function normalizeMeal(item, index) {
  const source = item || {}
  const rawCode = pickValue(
    source,
    ['mealType', 'code', 'key', 'type'],
    MEAL_TYPES[index]?.code || MEAL_TYPES[0].code
  )
  const code = keyMap[rawCode] ? rawCode : codeMap[rawCode] || MEAL_TYPES[index]?.code || MEAL_TYPES[0].code
  const config = MEAL_TYPES.find((meal) => meal.code === code) || MEAL_TYPES[index] || MEAL_TYPES[0]
  const suggestions = normalizeSuggestions(
    pickValue(
      source,
      [
        'tips',
        'mealSuggestions',
        'suggestions',
        'recommendations',
        'suggestionList',
        'adviceList',
        'mealSuggestionsText',
        'suggestionsText'
      ],
      []
    )
  )

  return {
    id: source.id === undefined || source.id === null ? '' : String(source.id),
    code: config.code,
    key: keyMap[config.code],
    name: pickValue(source, ['label', 'mealName', 'name'], config.name),
    shortName: config.shortName,
    enabled: normalizeEnabled(pickValue(source, ['enabled', 'status', 'visible', 'isEnabled'], 1)),
    time: pickValue(source, ['suggestedTime', 'time', 'recommendTime', 'mealTime'], config.time),
    title: pickValue(source, ['mealTitle', 'title', 'subtitle'], config.title),
    description: pickValue(
      source,
      ['content', 'coreDescription', 'description', 'coreInstruction', 'summary', 'detail'],
      config.description
    ),
    suggestionText: suggestions.length ? suggestions.join('\n') : config.suggestions.join('\n'),
    media: normalizeMediaList(source),
    sortNo: Number(source.sortNo) || index + 1
  }
}

function applyMealResponse(response) {
  const list = extractMealList(response)
  const defaults = createDefaultMeals()
  if (!list.length) {
    meals.value = defaults
    return
  }

  const normalized = list.map((item, index) => normalizeMeal(item, index))
  const normalizedMap = new Map(normalized.map((item) => [item.code, item]))
  meals.value = defaults.map((item, index) => normalizedMap.get(item.code) || item)
  if (!meals.value.some((item) => item.code === activeTab.value)) {
    activeTab.value = meals.value[0]?.code || MEAL_TYPES[0].code
  }
}

async function fetchConfig() {
  pageLoading.value = true
  try {
    const response = await getDietSixMeals()
    applyMealResponse(response)
  } catch (error) {
    meals.value = createDefaultMeals()
    ElMessage.error(error?.message || '饮食六餐配置加载失败')
  } finally {
    pageLoading.value = false
  }
}

function buildPayload() {
  const mealList = meals.value.map((meal) => {
    const suggestions = String(meal.suggestionText || '')
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean)
    const media = (meal.media || []).map((item) => ({
      mediaType: item.mediaType,
      url: String(item.url || '').trim()
    }))
    const imageUrl = media.find((item) => item.mediaType === 'IMAGE')?.url || ''
    const videoUrl = media.find((item) => item.mediaType === 'VIDEO')?.url || ''

    return {
      key: meal.key || keyMap[meal.code],
      label: meal.name,
      time: meal.time,
      title: meal.title,
      content: meal.description,
      tips: suggestions.join('\n'),
      media,
      imageUrl,
      videoUrl,
      enabled: Number(meal.enabled) === 1
    }
  })

  return {
    meals: mealList
  }
}


function isHttpUrl(value) {
  return /^https?:\/\/.+/i.test(String(value || '').trim())
}

function isMediaUrl(value) {
  const text = String(value || '').trim()
  return isHttpUrl(text) || text.startsWith('/')
}

function validateMeals() {
  for (const meal of meals.value) {
    const suggestions = String(meal.suggestionText || '')
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean)

    if (!meal.name?.trim()) return { meal, message: '请输入餐次名称' }
    if (!meal.time?.trim()) return { meal, message: '请输入建议时间' }
    if (!meal.title?.trim()) return { meal, message: '请输入本餐标题' }
    if (!meal.description?.trim()) return { meal, message: '请输入核心说明' }
    if (!suggestions.length) return { meal, message: '请至少输入一条本餐建议' }
    if (!getMediaCount(meal, 'IMAGE')) return { meal, message: '请至少添加一张本餐图片' }

    for (const media of meal.media || []) {
      const label = media.mediaType === 'VIDEO' ? '视频' : '图片'
      const url = String(media.url || '').trim()
      if (!url) return { meal, message: `请填写${label}地址，或删除空的媒体项` }
      if (url.length > 2048) return { meal, message: `${label}地址不能超过 2048 个字符` }
      if (!isMediaUrl(url)) {
        return { meal, message: `${label}地址需为 HTTP(S) 链接或以 / 开头的稳定路径` }
      }
    }
  }
  return null
}

async function handleSave() {
  if (hasUploading.value) {
    ElMessage.warning('媒体文件仍在上传，请等待上传完成后再保存')
    return
  }

  const invalid = validateMeals()
  if (invalid) {
    activeTab.value = invalid.meal.code
    ElMessage.warning(`${invalid.meal.name}：${invalid.message}`)
    return
  }

  saveLoading.value = true
  try {
    const response = await saveDietSixMeals(buildPayload())
    if (response) applyMealResponse(response)
    ElMessage.success('饮食六餐配置已保存')
  } catch (error) {
    ElMessage.error(error?.message || '保存失败，请稍后重试')
  } finally {
    saveLoading.value = false
  }
}

async function handleReset() {
  if (hasUploading.value) {
    ElMessage.warning('媒体文件仍在上传，请等待上传完成后再恢复默认配置')
    return
  }

  try {
    await ElMessageBox.confirm(
      '恢复默认后，当前六个餐次的文字、图片和视频配置将被默认内容替换。确认继续吗？',
      '恢复默认配置',
      {
        type: 'warning',
        confirmButtonText: '确认恢复',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--primary'
      }
    )
  } catch {
    return
  }

  resetLoading.value = true
  try {
    const response = await resetDietSixMeals()
    applyMealResponse(response)
    activeTab.value = MEAL_TYPES[0].code
    ElMessage.success('已恢复默认配置')
  } catch (error) {
    ElMessage.error(error?.message || '恢复默认失败，请稍后重试')
  } finally {
    resetLoading.value = false
  }
}

function getUploadLoading(code, mediaType) {
  return Number(uploadLoadingMap.value[`${code}_${mediaType}`] || 0)
}

function isMealUploading(code) {
  return MEDIA_SECTIONS.some((section) => getUploadLoading(code, section.type) > 0)
}

function getMediaCount(meal, mediaType) {
  return (meal?.media || []).filter((item) => item.mediaType === mediaType).length
}

function changeUploadLoading(code, mediaType, amount) {
  const key = `${code}_${mediaType}`
  const nextCount = Math.max(0, getUploadLoading(code, mediaType) + amount)
  uploadLoadingMap.value[key] = nextCount
}

const uploadReservations = new WeakMap()

function beforeMediaUpload(file, meal, mediaType) {
  const section = MEDIA_SECTIONS.find((item) => item.type === mediaType)
  if (!section) return false

  const fileName = String(file?.name || '')
  const allowedExtensions = mediaType === 'IMAGE'
    ? /\.(jpe?g|png|gif|webp)$/i
    : /\.mp4$/i
  const allowedMimeTypes = mediaType === 'IMAGE'
    ? ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
    : ['video/mp4']
  const mimeType = String(file?.type || '').toLowerCase()
  const validExtension = allowedExtensions.test(fileName)
  const validMimeType = !mimeType || allowedMimeTypes.includes(mimeType)

  if (!validExtension || !validMimeType) {
    ElMessage({
      type: 'warning',
      grouping: true,
      message: mediaType === 'IMAGE'
        ? '仅支持 JPG、JPEG、PNG、GIF、WebP 格式的图片'
        : '仅支持 MP4 格式的视频'
    })
    return false
  }

  if (Number(file?.size || 0) > MAX_MEDIA_FILE_SIZE) {
    ElMessage({
      type: 'warning',
      grouping: true,
      message: `${section.label}不能超过 20MB：${fileName}`
    })
    return false
  }

  const currentCount = getMediaCount(meal, mediaType)
  const uploadingCount = getUploadLoading(meal.code, mediaType)
  if (currentCount + uploadingCount >= section.maxCount) {
    ElMessage.warning(`每餐最多添加 ${section.maxCount} ${section.label}`)
    return false
  }

  const loadingKey = `${meal.code}_${mediaType}`
  uploadReservations.set(file, { meal, mediaType, loadingKey })
  changeUploadLoading(meal.code, mediaType, 1)
  return true
}

function handleAddMediaUrl(meal, mediaType) {
  const section = MEDIA_SECTIONS.find((item) => item.type === mediaType)
  const url = String(mediaUrlDrafts.value[mediaType] || '').trim()
  if (!url) {
    ElMessage.warning(`请输入${section.label}地址`)
    return
  }
  if (url.length > 2048) {
    ElMessage.warning(`${section.label}地址不能超过 2048 个字符`)
    return
  }
  if (!isMediaUrl(url)) {
    ElMessage.warning(`请输入有效的${section.label} HTTP(S) 地址或以 / 开头的稳定路径`)
    return
  }
  if (getMediaCount(meal, mediaType) + getUploadLoading(meal.code, mediaType) >= section.maxCount) {
    ElMessage.warning(`每餐最多添加 ${section.maxCount} ${section.label}`)
    return
  }

  meal.media.push(createMediaItem(mediaType, url))
  mediaUrlDrafts.value[mediaType] = ''
}

function moveMedia(meal, index, direction) {
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= meal.media.length) return
  const [media] = meal.media.splice(index, 1)
  meal.media.splice(targetIndex, 0, media)
}

function removeMedia(meal, index) {
  meal.media.splice(index, 1)
}

function extractMediaUrl(response) {
  if (!response) return ''
  if (typeof response === 'string') return response
  if (typeof response !== 'object') return ''
  if (Array.isArray(response)) {
    for (const item of response) {
      const url = extractMediaUrl(item)
      if (url) return url
    }
    return ''
  }
  if (response.data) return extractMediaUrl(response.data)
  if (response.result) return extractMediaUrl(response.result)

  const keys = [
    'url',
    'mediaUrl',
    'fileUrl',
    'cosUrl',
    'accessUrl',
    'linkUrl',
    'imageUrl',
    'videoUrl',
    'path',
    'filePath',
    'objectUrl'
  ]
  for (const key of keys) {
    if (response[key]) return String(response[key])
  }
  for (const value of Object.values(response)) {
    if (value && typeof value === 'object') {
      const url = extractMediaUrl(value)
      if (url) return url
    }
  }
  return ''
}

async function handleMediaUpload(option, meal, mediaType) {
  const file = option?.file
  if (!file) {
    const error = new Error('未获取到待上传文件')
    ElMessage.warning(error.message)
    throw error
  }

  const reservation = uploadReservations.get(file)
  const targetMeal = reservation?.meal || meal
  const targetType = reservation?.mediaType || mediaType
  if (!reservation) changeUploadLoading(targetMeal.code, targetType, 1)

  try {
    const response = await uploadDietSixMealMedia(file)
    const url = extractMediaUrl(response)
    if (!url) throw new Error('上传成功但未返回媒体地址')

    targetMeal.media.push(createMediaItem(targetType, url))
    ElMessage.success({
      message: targetType === 'IMAGE' ? '图片上传成功' : '视频上传成功',
      grouping: true
    })
  } catch (error) {
    ElMessage.error(error?.message || `${targetType === 'IMAGE' ? '图片' : '视频'}上传失败`)
    throw error
  } finally {
    uploadReservations.delete(file)
    changeUploadLoading(targetMeal.code, targetType, -1)
  }
}

onMounted(() => {
  meals.value = createDefaultMeals()
  fetchConfig()
  window.addEventListener('resize', updateMediaCarouselState)
  resetPreviewMediaCarousel()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateMediaCarouselState)
  previewMediaResizeObserver?.disconnect()
  previewMediaResizeObserver = null
})
</script>

<style scoped>
.diet-page {
  --el-color-primary: #2563eb;
  min-height: 100%;
  color: #1f2937;
}

.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 20px;
}

.page-head h1 {
  margin: 0;
  font-size: 24px;
  line-height: 1.3;
  font-weight: 700;
  color: #111827;
}

.page-head p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #9ca3af;
}

.head-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.enabled-tag {
  height: 30px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 600;
}

.save-btn {
  background: #16a34a;
  border-color: #16a34a;
}

.save-btn:hover,
.save-btn:focus {
  background: #15803d;
  border-color: #15803d;
}

.diet-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 390px;
  gap: 20px;
  align-items: stretch;
}

.editor-card,
.preview-card {
  border: 1px solid #edf0f5;
  border-radius: 12px;
  max-height: 900px;
}

:deep(.editor-card .el-card__header),
:deep(.preview-card .el-card__header) {
  padding: 18px 20px;
}

:deep(.editor-card .el-card__body),
:deep(.preview-card .el-card__body) {
  padding: 18px 20px 20px;
}

.card-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.card-title h3 {
  margin: 0;
  font-size: 16px;
  line-height: 1.4;
  font-weight: 700;
  color: #111827;
}

.card-title p {
  margin: 6px 0 0;
  font-size: 12px;
  color: #9ca3af;
}

.meal-tabs {
  margin-bottom: 4px;
}

.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

/* .el-tabs__item {
  padding: 0 10px !important;
} */

.tab-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d1d5db;
}

.tab-dot.on {
  background: #16a34a;
}

.meal-form {
  padding-top: 12px;
}

.form-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 14px 16px;
  margin-bottom: 18px;
  background: #f8fafc;
  border: 1px solid #eef2f7;
  border-radius: 10px;
}

.form-switch-row strong {
  font-size: 14px;
  font-weight: 700;
  color: #1f2937;
}

.form-switch-row p {
  margin: 5px 0 0;
  font-size: 12px;
  color: #9ca3af;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 18px;
}

:deep(.meal-form .el-form-item__label) {
  padding-bottom: 7px;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.diet-media-form-item {
  margin-bottom: 0;
}

.diet-media-form-item :deep(.el-form-item__content) {
  width: 100%;
}

.media-editor {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
  gap: 16px;
  width: 100%;
}

.media-type-section {
  min-width: 0;
  padding: 14px;
  background: #f8fafc;
  border: 1px solid #e8edf3;
  border-radius: 10px;
}

.media-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.media-section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: #2563eb;
}

.media-section-title strong {
  font-size: 14px;
  font-weight: 700;
  color: #1f2937;
}

.media-count {
  font-size: 12px;
  color: #64748b;
}

.media-section-title em {
  margin-left: 2px;
  font-size: 11px;
  font-style: normal;
  color: #ef4444;
}

.media-uploading-text {
  font-size: 12px;
  color: #2563eb;
}

.media-uploader {
  width: 100%;
}

.media-uploader :deep(.el-upload) {
  width: 100%;
}

.media-uploader :deep(.el-upload-dragger) {
  width: 100%;
  padding: 18px 12px 14px;
  background: #ffffff;
  border-color: #d8e1ec;
  border-radius: 8px;
}

.media-uploader :deep(.el-upload-dragger:hover) {
  border-color: #2563eb;
}

.media-uploader :deep(.el-icon--upload) {
  margin-bottom: 6px;
  font-size: 36px;
  color: #60a5fa;
}

.media-uploader :deep(.el-upload__text) {
  font-size: 12px;
  color: #4b5563;
}

.media-uploader :deep(.el-upload__tip) {
  margin-top: 7px;
  font-size: 11px;
  line-height: 1.5;
  color: #94a3b8;
}

.media-url-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  margin-top: 10px;
}

.media-url-line :deep(.el-input__wrapper) {
  background: #ffffff;
}

.media-url-line .el-button {
  height: 32px;
  padding: 0 12px;
  white-space: nowrap;
}

.media-order-panel {
  grid-column: 1 / -1;
  min-width: 0;
  padding-top: 16px;
  border-top: 1px dashed #dbe3ec;
}

.media-order-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.media-order-head strong {
  display: block;
  font-size: 14px;
  color: #1f2937;
}

.media-order-head span {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #94a3b8;
}

.media-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.media-list-item {
  display: grid;
  grid-template-columns: 76px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 10px;
  background: #ffffff;
  border: 1px solid #e8edf3;
  border-radius: 9px;
}

.media-thumb {
  width: 76px;
  height: 62px;
  overflow: hidden;
  background: #f1f5f9;
  border-radius: 7px;
}

.media-thumb :deep(.el-image) {
  display: block;
  width: 100%;
  height: 100%;
}

.media-thumb-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 24px;
  color: #94a3b8;
}

.media-fields {
  min-width: 0;
}

.media-item-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.media-item-toolbar > span {
  font-size: 11px;
  color: #94a3b8;
}

.media-item-actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.media-item-actions .el-button + .el-button {
  margin-left: 0;
}

.preview-card :deep(.el-card__body) {
  display: flex;
  justify-content: center;
}

.phone-shell {
  position: relative;
  width: 100%;
  max-width: 340px;
  max-height: 680px;
  overflow: hidden;
  background: #f6f8fb;
  border: 8px solid #111827;
  border-radius: 30px;
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.18);
}

.phone-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 16px;
  background: #ffffff;
  font-size: 11px;
  font-weight: 700;
  color: #374151;
}

.phone-icons {
  display: inline-flex;
  align-items: flex-end;
  gap: 3px;
  height: 12px;
}

.phone-icons i {
  display: block;
  width: 4px;
  border-radius: 2px;
  background: #374151;
}

.phone-icons i:nth-child(1) {
  height: 5px;
}

.phone-icons i:nth-child(2) {
  height: 8px;
}

.phone-icons i:nth-child(3) {
  height: 11px;
}

.phone-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px;
  background: #ffffff;
  border-bottom: 1px solid #eef2f7;
}

.phone-header strong {
  display: block;
  font-size: 18px;
  line-height: 1.3;
  font-weight: 700;
  color: #111827;
}

.phone-header p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #9ca3af;
}

.phone-tabs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
  padding: 10px 8px;
  background: #ffffff;
}

.phone-tab {
  padding: 7px 2px;
  text-align: center;
  font-size: 11px;
  color: #6b7280;
  border-radius: 999px;
}

.phone-tab.active {
  color: #1d4ed8;
  font-weight: 700;
  background: #e8f1ff;
}

.phone-tab.off {
  color: #c0c4cc;
}

.phone-body {
  position: relative;
  padding: 12px;
}

.meal-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  font-size: 12px;
  color: #6b7280;
}

.phone-cover {
  width: 100%;
  height: 168px;
  overflow: hidden;
  background: #e5e7eb;
  border-radius: 14px;
}

.cover-image {
  width: 100%;
  height: 100%;
  display: block;
}

.cover-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  color: #9ca3af;
  font-size: 12px;
  background: linear-gradient(135deg, #f3f4f6, #e9eef5);
}

.cover-placeholder .el-icon {
  font-size: 28px;
}

.phone-content {
  position: relative;
  margin-top: 12px;
  padding: 16px;
  background: #ffffff;
  border-radius: 14px;
}

.phone-content h4 {
  margin: 0;
  font-size: 17px;
  line-height: 1.45;
  font-weight: 700;
  color: #111827;
}

.core-text {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: #6b7280;
}

.phone-section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 18px 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: #1f2937;
}

.phone-section-title span {
  width: 4px;
  height: 14px;
  border-radius: 4px;
  background: #16a34a;
}

.suggestion-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.suggestion-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.55;
  color: #374151;
}

.suggestion-list em {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  border-radius: 50%;
  background: #e8f1ff;
  color: #2563eb;
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
}

.phone-video {
  display: block;
  width: 100%;
  height: 170px;
  background: #111827;
  border-radius: 12px;
}

.disabled-mask {
  position: absolute;
  z-index: 3;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  text-align: center;
  background: rgba(248, 250, 252, 0.88);
  backdrop-filter: blur(3px);
}

.disabled-mask .el-icon {
  font-size: 34px;
  color: #f59e0b;
}

.disabled-mask strong {
  font-size: 17px;
  color: #92400e;
}

.disabled-mask span {
  font-size: 13px;
  color: #b45309;
}
.phone-media-carousel {
  position: relative;
  min-width: 0;
}

.phone-media-list {
  display: flex;
  flex-direction: row;
  gap: 8px;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.phone-media-list::-webkit-scrollbar {
  display: none;
}

.phone-media-slide {
  flex: 0 0 100%;
  min-width: 0;
  height: 200px;
  overflow: hidden;
  background: #111827;
  border-radius: 14px;
  scroll-snap-align: start;
  scroll-snap-stop: always;
}

.phone-media-slide .phone-cover,
.phone-media-slide .phone-video {
  width: 100%;
  height: 100%;
  flex: none;
  border-radius: inherit;
}

.phone-media-slide .cover-image,
.phone-media-slide .phone-video {
  object-fit: cover;
}

.media-carousel-arrow {
  position: absolute;
  z-index: 2;
  top: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  color: #1f2937;
  cursor: pointer;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(226, 232, 240, 0.9);
  border-radius: 50%;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.18);
  transform: translateY(-50%);
  transition: color 0.2s, background 0.2s, opacity 0.2s;
}

.media-carousel-arrow:hover:not(:disabled) {
  color: #ffffff;
  background: #2563eb;
}

.media-carousel-arrow.is-prev {
  left: 8px;
}

.media-carousel-arrow.is-next {
  right: 8px;
}

.media-carousel-arrow:disabled {
  color: #cbd5e1;
  cursor: not-allowed;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: none;
  opacity: 0.65;
}

.media-carousel-indicator {
  position: absolute;
  top: 8px;
  right: 8px;
  min-width: 34px;
  padding: 3px 8px;
  font-size: 11px;
  line-height: 1.4;
  color: #ffffff;
  text-align: center;
  pointer-events: none;
  background: rgba(15, 23, 42, 0.58);
  border-radius: 999px;
}

@media (max-width: 900px) {
  .diet-layout {
    grid-template-columns: 1fr;
  }

  .preview-card :deep(.el-card__body) {
    justify-content: flex-start;
  }

  .phone-shell {
    max-width: none;
    min-height: 640px;
  }
}

@media (max-width: 768px) {
  .page-head {
    flex-direction: column;
  }

  .head-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .form-grid,
  .media-url-line {
    grid-template-columns: 1fr;
  }

  .media-url-line .el-button {
    width: 100%;
  }

  .media-list-item {
    grid-template-columns: 60px minmax(0, 1fr);
    align-items: start;
  }

  .media-thumb {
    width: 60px;
    height: 54px;
  }

  .media-item-actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
    padding-top: 6px;
    border-top: 1px solid #f1f5f9;
  }

  .media-order-head {
    align-items: flex-start;
  }

  .phone-shell {
    min-height: 600px;
    border-width: 6px;
    border-radius: 24px;
  }
}
</style>
