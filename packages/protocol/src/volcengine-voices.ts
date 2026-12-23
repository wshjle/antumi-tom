// Official Volcengine Doubao Seed-TTS voice and language/dialect catalogs.
// Sourced from official Volcengine Doubao Voice docs (TTS 3.0: 6561/2851033, TTS 2.0/1.0: 6561/1257544, languages: 6561/2850787).

export type VolcengineSpeakerPreset = {
  readonly id: string
  readonly name: string
  readonly gender: 'female' | 'male'
  readonly series: 'seed-tts-3.0' | 'seed-tts-2.0' | 'seed-tts-1.0'
  readonly category: string
  readonly style: string
  readonly previewUrl?: string
}

export type VolcengineLanguagePreset = {
  readonly code: string
  readonly label: string
  readonly group: 'auto' | 'dialect' | 'language'
}

export const VOLCENGINE_LANGUAGE_PRESETS: readonly VolcengineLanguagePreset[] = [
  { code: 'auto', label: '自动检测（默认）', group: 'auto' },
  { code: 'zh', label: '中文（普通话）', group: 'auto' },
  // Official Chinese dialects supported across Seed-TTS 3.0 voices (docs/6561/2850787)
  { code: 'yue', label: '粤语', group: 'dialect' },
  { code: 'zh-CN-x-sichuan', label: '四川话', group: 'dialect' },
  { code: 'zh-CN-x-dongbei', label: '东北话', group: 'dialect' },
  { code: 'zh-CN-x-shanghai', label: '上海话', group: 'dialect' },
  { code: 'zh-CN-x-beijing', label: '北京话', group: 'dialect' },
  { code: 'zh-CN-x-tianjin', label: '天津话', group: 'dialect' },
  { code: 'zh-CN-x-taiwan', label: '台湾口音', group: 'dialect' },
  { code: 'zh-CN-x-minnan', label: '闽南语', group: 'dialect' },
  { code: 'zh-CN-x-kejia', label: '客家话', group: 'dialect' },
  { code: 'zh-CN-x-changsha', label: '长沙话', group: 'dialect' },
  { code: 'zh-CN-x-henan', label: '河南话', group: 'dialect' },
  { code: 'zh-CN-x-hubei', label: '湖北话', group: 'dialect' },
  { code: 'zh-CN-x-shaanxi', label: '陕西话', group: 'dialect' },
  { code: 'zh-CN-x-shandong', label: '山东话', group: 'dialect' },
  { code: 'zh-CN-x-nanjing', label: '南京话', group: 'dialect' },
  { code: 'zh-CN-x-nanchang', label: '南昌话', group: 'dialect' },
  { code: 'zh-CN-x-tangshan', label: '唐山话', group: 'dialect' },
  // Major international languages
  { code: 'en', label: '英语（美式）', group: 'language' },
  { code: 'en-GB', label: '英语（英式）', group: 'language' },
  { code: 'ja', label: '日语', group: 'language' },
  { code: 'ko', label: '韩语', group: 'language' },
  { code: 'fr', label: '法语', group: 'language' },
  { code: 'de', label: '德语', group: 'language' },
  { code: 'es', label: '西班牙语', group: 'language' },
  { code: 'es-MX', label: '西班牙语（墨西哥）', group: 'language' },
  { code: 'pt', label: '葡萄牙语', group: 'language' },
  { code: 'pt-BR', label: '葡萄牙语（巴西）', group: 'language' },
  { code: 'it', label: '意大利语', group: 'language' },
  { code: 'ru', label: '俄语', group: 'language' },
  { code: 'th', label: '泰语', group: 'language' },
  { code: 'vi', label: '越南语', group: 'language' },
  { code: 'id', label: '印度尼西亚语', group: 'language' },
  { code: 'ms', label: '马来语', group: 'language' },
  { code: 'ar', label: '阿拉伯语', group: 'language' }
] as const

export function findVolcengineDialectLabel(code: string): string | null {
  const item = VOLCENGINE_LANGUAGE_PRESETS.find((p) => p.code === code && p.group === 'dialect')
  return item ? item.label : null
}

export const VOLCENGINE_SPEAKER_PRESETS: readonly VolcengineSpeakerPreset[] = [
  {
    "id": "multi_female_tuanzi_v3_uranus_bigtts",
    "name": "团子 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4bedf8ea04e52978d56b00d358f397ca.wav"
  },
  {
    "id": "multi_male_taocheng_v3_uranus_bigtts",
    "name": "小天 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4b5db3c199e94e5eaa70e32e882243ff.wav"
  },
  {
    "id": "multi_male_m191_v3_uranus_bigtts",
    "name": "云舟 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_0f913f682e40df02f45e4a00d1a2d5cb.wav"
  },
  {
    "id": "multi_female_zhixingnv_v3_uranus_bigtts",
    "name": "知性女声 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_11dec51cfb1a88f6eb9188742d7f36c3.mp3"
  },
  {
    "id": "multi_female_xinlingjitang_v3_uranus_bigtts",
    "name": "心灵鸡汤 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_0fe84b3ef7c4c67a9d768ded583257df.mp3"
  },
  {
    "id": "multi_female_wenrouxiaoya_v3_uranus_bigtts",
    "name": "温柔小雅 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_82c2782b2bf6b13700dac469f9c27e00.mp3"
  },
  {
    "id": "multi_male_youyoujunzi_v3_uranus_bigtts",
    "name": "悠悠君子 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_2f5df3b5f1f2262dee2244d5553a4fa2.mp3"
  },
  {
    "id": "multi_female_wenroushunv_v3_uranus_bigtts",
    "name": "温柔淑女 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文 · 番茄小说同款,豆包同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_2cc58593ed9eaffcf7a44bd95bc344e5.mp3"
  },
  {
    "id": "multi_male_yangguangqingnian_v3_uranus_bigtts",
    "name": "阳光青年 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cdf55bd5cc6a40816bafd9f2983871e3.mp3"
  },
  {
    "id": "multi_female_kefunvsheng_v3_uranus_bigtts",
    "name": "暖阳女声 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cc09ebca7afa026dc3b307f7561f63dc.mp3"
  },
  {
    "id": "multi_female_huoliyingxiao_nv_v3_uranus_bigtts",
    "name": "活力小满 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_fac4b75253fbdf4d078e897a630a9e21.mp3"
  },
  {
    "id": "multi_female_wenroucuishou_lingling_v3_uranus_bigtts",
    "name": "外呼凌凌 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_d8a4c80b4af5b86ed696c8ea01c69bb1.mp3"
  },
  {
    "id": "multi_female_jietingkefu_wanjun_v3_uranus_bigtts",
    "name": "客服婉君 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_83856546fe42ac22371a1e4b78abe2d9.mp3"
  },
  {
    "id": "multi_female_yingxiaokefu_xiaonan_v3_uranus_bigtts",
    "name": "营销小楠 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_21df81ad5eaa3d1029f4eeb4338967b0.mp3"
  },
  {
    "id": "multi_female_yingyujiaoxue_v3_uranus_bigtts",
    "name": "Tina老师 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cb866e18319a23d839e70fafc39f7892.mp3"
  },
  {
    "id": "multi_female_xiaoxue_v3_uranus_bigtts",
    "name": "儿童绘本 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_543785cdd323900a3930b6f284685b7c.mp3"
  },
  {
    "id": "multi_male_xuanyijieshuo_v3_uranus_bigtts",
    "name": "悬疑解说 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "中文 · 抖音同款,豆包同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_451d50f750c70fb7b7901607340b7a7f.mp3"
  },
  {
    "id": "multi_female_shaoergushi_v3_uranus_bigtts",
    "name": "少儿故事 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_5414e25366990b1048bb81abd4af10bf.mp3"
  },
  {
    "id": "multi_male_shenyeboke_v3_uranus_bigtts",
    "name": "深夜播客 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "中文 · 剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_edf95a8990534a957eaf08d9c01eae1b.mp3"
  },
  {
    "id": "multi_male_qingcang_v3_uranus_bigtts",
    "name": "擎苍 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "中文 · 番茄小说同款,豆包同款,抖音同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_fbd5817a9532ae4762ce99ec540f4551.mp3"
  },
  {
    "id": "multi_female_tvbnv_v3_uranus_bigtts",
    "name": "TVB女声 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文 · 抖音同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7c040c352a50a65fe6032ebd9ed1fef8.mp3"
  },
  {
    "id": "multi_male_yizhipiannan_v3_uranus_bigtts",
    "name": "译制片男 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文 · 抖音同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e9686873da60cd89c4d508415c2309a1.mp3"
  },
  {
    "id": "multi_female_qiaopinv_v3_uranus_bigtts",
    "name": "俏皮女声 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_44f04954fdbe35cd6a1bf2715d00fa23.mp3"
  },
  {
    "id": "multi_male_sunwukong_v3_uranus_bigtts",
    "name": "猴哥 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文 · 抖音同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_d755a4d1a72c2e3d13be0597b1c88b54.mp3"
  },
  {
    "id": "multi_female_peiqi_v3_uranus_bigtts",
    "name": "佩奇猪 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文 · 抖音同款,豆包同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_be41d54411b9dfcee24757ecde663d41.mp3"
  },
  {
    "id": "multi_male_ruyayichen_v3_uranus_bigtts",
    "name": "儒雅逸辰 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_b316a4beeb06943c618d7d5c8a6caf34.mp3"
  },
  {
    "id": "multi_female_mizai_v3_uranus_bigtts",
    "name": "黑猫侦探社咪仔 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文 · 抖音同款,剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c24ef8a71861ba40dde4e5dab5fd0bc9.mp3"
  },
  {
    "id": "multi_male_liangsangmengzai_v3_uranus_bigtts",
    "name": "亮嗓萌仔 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_a791d8ff3b92708361c6fcb907fd57df.mp3"
  },
  {
    "id": "multi_female_liuchangnv_v3_uranus_bigtts",
    "name": "流畅女声 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_308b020a84a8394223cb405d8f16c0bc.mp3"
  },
  {
    "id": "multi_male_lanyinmianbao_v3_uranus_bigtts",
    "name": "懒音绵宝 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "视频配音",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_ba145c25d700a0ba6cf8a64ab6532cf1.mp3"
  },
  {
    "id": "multi_female_chunribu_v3_uranus_bigtts",
    "name": "春日部姐姐 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "中文 · 剪映同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_cb2098f9f4e7c998c3c6d89e95749555.mp3"
  },
  {
    "id": "multi_female_xiaohe_taiwan_v3_uranus_bigtts",
    "name": "小何 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "中文",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_6092144ee11ad988d864d5bb4da0ba0a.mp3"
  },
  {
    "id": "multi_male_kailangdidi_v3_uranus_bigtts",
    "name": "开朗弟弟 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "中文 · 剪映同款,抖音同款",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4e2efd8d7e09442bd4b3cbd8ccdccbcb.mp3"
  },
  {
    "id": "multi_female_changshadialectfemalevoicedb_1_v3_uranus_bigtts",
    "name": "长沙小湘 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "长沙话",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_1a17b0dd71659fbb53c869f6b467ad6d.mp3"
  },
  {
    "id": "multi_male_cantonesemalevoicedb_3_v3_uranus_bigtts",
    "name": "粤语小滨 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "粤语（香港口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e38f383301bffd330ed06812c87ab53e.mp3"
  },
  {
    "id": "multi_female_henandialectfemalevoicedb_1_v3_uranus_bigtts",
    "name": "豫州小妮 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "河南话",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_b138168bb04b0ad36ae296eb006e1ad0.mp3"
  },
  {
    "id": "multi_female_sichuandialectfemalevoicedb_3_v3_uranus_bigtts",
    "name": "安逸川妹 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "四川话",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_48ec5c531d3be00908909c4aa8fbd10c.mp3"
  },
  {
    "id": "multi_female_cantonesefemalevoicedb_4_v3_uranus_bigtts",
    "name": "粤语小洁 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "粤语（香港口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_347ddab5aa5101d95dffe14dfe6fb043.mp3"
  },
  {
    "id": "multi_male_jamie_v3_uranus_bigtts",
    "name": "Jamie 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "通用场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_35c066d67b737bbf96e476798142f72c.wav"
  },
  {
    "id": "multi_female_sarah_v3_uranus_bigtts",
    "name": "Sarah 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_aca21fe274c60aab2352b57bd23b59e2.mp3"
  },
  {
    "id": "multi_female_wenrouzhishijieshuonv_v3_uranus_bigtts",
    "name": "Megan 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_272c2094bedeac0d2ec771c219f86c6f.mp3"
  },
  {
    "id": "multi_female_scarlet_p1_v3_uranus_bigtts",
    "name": "Scarlet 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_5c5ed3a5b9509254984e5e1008772449.mp3"
  },
  {
    "id": "multi_female_lana_del_rey_parky_s_p1_v3_uranus_bigtts",
    "name": "Ivy 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_5e8acb408c1dda707dab340ec78cf47b.mp3"
  },
  {
    "id": "multi_female_jenny_v3_uranus_bigtts",
    "name": "Jenny 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "客服场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_2d4a5e0fa77052381bb5aca6e3d0d173.mp3"
  },
  {
    "id": "multi_female_zendaya_p1_v3_uranus_bigtts",
    "name": "Zendaya 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7ce85a5b1a5df874c61ff5bbc40501a2.mp3"
  },
  {
    "id": "multi_female_myra_cmb_v3_uranus_bigtts",
    "name": "Sunny 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7608f74673225ee7b9507783cae1d6c6.mp3"
  },
  {
    "id": "multi_female_myra_v3_uranus_bigtts",
    "name": "Myra 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c9412869f09850dc5da5fc1e8fe42a1f.mp3"
  },
  {
    "id": "multi_male_michael_kevin_v3_uranus_bigtts",
    "name": "Michael_Kevin 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_79c1d3a020acf1c4180009477c3fc5f8.mp3"
  },
  {
    "id": "multi_male_michael_v3_uranus_bigtts",
    "name": "Hank 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_9913131949cb1b9c79d8c1904860435c.mp3"
  },
  {
    "id": "multi_female_mel_v3_uranus_bigtts",
    "name": "Mel 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c7ca69cf05600613d16a3edd04702b6f.mp3"
  },
  {
    "id": "multi_male_kevin_v3_uranus_bigtts",
    "name": "Kevin 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e8911393a7375d50ab04a099e105e091.mp3"
  },
  {
    "id": "multi_male_josh_coery_v3_uranus_bigtts",
    "name": "Josiah 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "教学场景",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_bb1371b05c5e47b664ad7c63396a4b70.mp3"
  },
  {
    "id": "multi_male_m208_v3_uranus_bigtts",
    "name": "Levi 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_4360efca59d39be6f7dec5bb75038cf4.wav"
  },
  {
    "id": "multi_male_audiobooknick_v3_uranus_bigtts",
    "name": "Peter 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_02e8eabb0cf31639eb382a3caa5666d9.mp3"
  },
  {
    "id": "multi_male_mpho_v3_uranus_bigtts",
    "name": "Owen 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_22545a2d1b0e8781d6b2a7e38b6c9dcc.mp3"
  },
  {
    "id": "multi_male_benukaudiobook_v3_uranus_bigtts",
    "name": "Tobias 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "英语（英式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_8d139c4217d637f61fd32627f16e52d6.wav"
  },
  {
    "id": "multi_male_marcus_v3_uranus_bigtts",
    "name": "Marcus 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "有声阅读",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_01dbe28f815a36c57e6bbe48fdaa174d.mp3"
  },
  {
    "id": "multi_male_tim_v3_uranus_bigtts",
    "name": "Tim 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_7daa5dfcecce8c4533d1dd51431f73a8.wav"
  },
  {
    "id": "multi_female_stokie_v3_uranus_bigtts",
    "name": "Stokie 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（英式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_dcaf69e39765b812985fc5293ff384bd.wav"
  },
  {
    "id": "multi_female_lisa_v3_uranus_bigtts",
    "name": "Lisa 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_1059a6649e671c939e0f0ddff6f9c38e.wav"
  },
  {
    "id": "multi_female_lisaamused_v3_uranus_bigtts",
    "name": "Grace 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_25340f84ae4dfbe89ad6455da55c02ad.wav"
  },
  {
    "id": "multi_female_dacey_v3_uranus_bigtts",
    "name": "Dacey 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_c97050c55b0d411225eb466b5dacfee2.wav"
  },
  {
    "id": "multi_male_emompho_v3_uranus_bigtts",
    "name": "Mpho 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_176aca1fa6748ffcd818794fb96e24d3.mp3"
  },
  {
    "id": "multi_female_emosarah_v3_uranus_bigtts",
    "name": "Naomi 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "陪聊",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_59324592638d0a304178f0fb86c2cd59.mp3"
  },
  {
    "id": "multi_female_sharron_v3_uranus_bigtts",
    "name": "Sharron 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_fc5e44ea5d1535f3cc627fe7bd10440f.mp3"
  },
  {
    "id": "multi_male_motivational-coach_v3_uranus_bigtts",
    "name": "Rory 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_0c01f50174289df86172326e0db0c46a.mp3"
  },
  {
    "id": "multi_female_rachel_p1_v3_uranus_bigtts",
    "name": "Rachel 3.0",
    "gender": "female",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_41c3a28bb48bdb28d2d5ae7172c34600.mp3"
  },
  {
    "id": "multi_male_michael-mouse_v3_uranus_bigtts",
    "name": "Chip 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_068fe83b0898a8bb3a94604f6d4225ef.mp3"
  },
  {
    "id": "multi_male_joker_v3_uranus_bigtts",
    "name": "Joker 3.0",
    "gender": "male",
    "series": "seed-tts-3.0",
    "category": "趣味口音",
    "style": "英语（美式口音）",
    "previewUrl": "https://portal.volccdn.com/obj/volcfe/cloud-universal-doc/upload_e0062e52630ab48b37484a620b8daf4d.mp3"
  },
  {
    "id": "zh_female_tuanzi_uranus_bigtts",
    "name": "团子 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_xiaohe_uranus_bigtts",
    "name": "小何 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_vv_uranus_bigtts",
    "name": "Vivi 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_linjianvhai_uranus_bigtts",
    "name": "邻家女孩 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_shenyeboke_uranus_bigtts",
    "name": "深夜播客 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_qingxinnvsheng_uranus_bigtts",
    "name": "清新女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_yingyujiaoxue_uranus_bigtts",
    "name": "Tina老师 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_tiancaitongsheng_uranus_bigtts",
    "name": "天才童声 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_gufengshaoyu_uranus_bigtts",
    "name": "古风少御 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_sunwukong_uranus_bigtts",
    "name": "猴哥 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_cixingjieshuonan_uranus_bigtts",
    "name": "磁性解说男声 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_male_lanyinmianbao_uranus_bigtts",
    "name": "懒音绵宝 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_tangseng_uranus_bigtts",
    "name": "唐僧 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款"
  },
  {
    "id": "zh_male_aojiaobazong_uranus_bigtts",
    "name": "傲娇霸总 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_qingshuangnanda_uranus_bigtts",
    "name": "清爽男大 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 豆包同款"
  },
  {
    "id": "zh_female_ganmaodianyin_uranus_bigtts",
    "name": "感冒电音姐姐 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_male_kailangxuezhang_uranus_bigtts",
    "name": "开朗学长 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 豆包同款"
  },
  {
    "id": "zh_female_linxiao_uranus_bigtts",
    "name": "林潇 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_zhixingnv_uranus_bigtts",
    "name": "知性女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_xuanyijieshuo_uranus_bigtts",
    "name": "悬疑解说 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_jitangmei_uranus_bigtts",
    "name": "鸡汤妹妹 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 抖音同款,豆包同款"
  },
  {
    "id": "zh_male_naiqimengwa_uranus_bigtts",
    "name": "奶气萌娃 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 剪映同款,豆包同款"
  },
  {
    "id": "zh_female_tvbnv_uranus_bigtts",
    "name": "TVB女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_tianmeiyueyue_uranus_bigtts",
    "name": "甜美悦悦 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_wuzetian_uranus_bigtts",
    "name": "武则天 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 剪映同款"
  },
  {
    "id": "zh_female_gaolengyujie_uranus_bigtts",
    "name": "高冷御姐 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_lingling_uranus_bigtts",
    "name": "玲玲姐姐 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_yuanboxiaoshu_uranus_bigtts",
    "name": "渊博小叔 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_wenjingmaomao_uranus_bigtts",
    "name": "文静毛毛 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 豆包同款"
  },
  {
    "id": "zh_female_kefunvsheng_uranus_bigtts",
    "name": "暖阳女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "客服场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_shuangkuaisisi_uranus_bigtts",
    "name": "爽快思思 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_youyoujunzi_uranus_bigtts",
    "name": "悠悠君子 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 豆包同款"
  },
  {
    "id": "zh_female_gujie_uranus_bigtts",
    "name": "顾姐 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_female_liuchangnv_uranus_bigtts",
    "name": "流畅女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_dayi_uranus_bigtts",
    "name": "大壹 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_gaolengchenwen_uranus_bigtts",
    "name": "高冷沉稳 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 猫箱同款"
  },
  {
    "id": "zh_male_yangguangqingnian_uranus_bigtts",
    "name": "阳光青年 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_jitangnv_uranus_bigtts",
    "name": "鸡汤女 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_taocheng_uranus_bigtts",
    "name": "小天 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_popo_uranus_bigtts",
    "name": "婆婆 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_shaoergushi_uranus_bigtts",
    "name": "少儿故事 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_zhuangzhou_uranus_bigtts",
    "name": "庄周 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_female_wenroushunv_uranus_bigtts",
    "name": "温柔淑女 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 番茄小说同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_lubanqihao_uranus_bigtts",
    "name": "鲁班七号 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_yizhipiannan_uranus_bigtts",
    "name": "译制片男 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_silang_uranus_bigtts",
    "name": "四郎 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_fanjuanqingnian_uranus_bigtts",
    "name": "反卷青年 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_wenroumama_uranus_bigtts",
    "name": "温柔妈妈 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_tianmeixiaoyuan_uranus_bigtts",
    "name": "甜美小源 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_mizai_uranus_bigtts",
    "name": "黑猫侦探社咪仔 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_zhishuaiyingzi_uranus_bigtts",
    "name": "直率英子 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_baqiqingshu_uranus_bigtts",
    "name": "霸气青叔 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "中文 · 多语种 · 番茄小说同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_kailangdidi_uranus_bigtts",
    "name": "开朗弟弟 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_male_wennuanahu_uranus_bigtts",
    "name": "温暖阿虎 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_xinlingjitang_uranus_bigtts",
    "name": "心灵鸡汤 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_ruyayichen_uranus_bigtts",
    "name": "儒雅逸辰 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_meilinvyou_uranus_bigtts",
    "name": "魅力女友 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_dongfanghaoran_uranus_bigtts",
    "name": "东方浩然 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_qingcang_uranus_bigtts",
    "name": "擎苍 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 番茄小说同款,豆包同款,抖音同款,剪映同款"
  },
  {
    "id": "zh_female_tianmeitaozi_uranus_bigtts",
    "name": "甜美桃子 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_shaonianzixin_uranus_bigtts",
    "name": "少年梓辛 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_jieshuoxiaoming_uranus_bigtts",
    "name": "解说小明 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_chanmeinv_uranus_bigtts",
    "name": "谄媚女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_male_huolixiaoge_uranus_bigtts",
    "name": "活力小哥 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_wenrouxiaoya_uranus_bigtts",
    "name": "温柔小雅 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_nvleishen_uranus_bigtts",
    "name": "女雷神 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 剪映同款,豆包同款"
  },
  {
    "id": "zh_male_zhubajie_uranus_bigtts",
    "name": "猪八戒 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 豆包同款,剪映同款"
  },
  {
    "id": "zh_female_jiaochuannv_uranus_bigtts",
    "name": "娇喘女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 抖音同款,剪映同款"
  },
  {
    "id": "zh_female_qingchezizi_uranus_bigtts",
    "name": "清澈梓梓 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_linjiananhai_uranus_bigtts",
    "name": "邻家男孩 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_kailangjiejie_uranus_bigtts",
    "name": "开朗姐姐 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_qiaopinv_uranus_bigtts",
    "name": "俏皮女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_peiqi_uranus_bigtts",
    "name": "佩奇猪 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_cancan_uranus_bigtts",
    "name": "知性灿灿 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_sajiaoxuemei_uranus_bigtts",
    "name": "撒娇学妹 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_ruyaqingnian_uranus_bigtts",
    "name": "儒雅青年 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 番茄小说同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_roumeinvyou_uranus_bigtts",
    "name": "柔美女友 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_yingtaowanzi_uranus_bigtts",
    "name": "樱桃丸子 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_qinqienv_uranus_bigtts",
    "name": "亲切女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 豆包同款"
  },
  {
    "id": "zh_female_mengyatou_uranus_bigtts",
    "name": "萌丫头 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_tiexinnvsheng_uranus_bigtts",
    "name": "贴心女声 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_m191_uranus_bigtts",
    "name": "云舟 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_male_wenrouxiaoge_uranus_bigtts",
    "name": "温柔小哥 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_kuailexiaodong_uranus_bigtts",
    "name": "快乐小东 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 豆包同款"
  },
  {
    "id": "zh_male_xionger_uranus_bigtts",
    "name": "熊二 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_male_liangsangmengzai_uranus_bigtts",
    "name": "亮嗓萌仔 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_female_sophie_uranus_bigtts",
    "name": "魅力苏菲 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_guanggaojieshuo_uranus_bigtts",
    "name": "广告解说 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种 · 剪映同款"
  },
  {
    "id": "zh_female_chunribu_uranus_bigtts",
    "name": "春日部姐姐 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "中文 · 多语种 · 抖音同款,豆包同款,剪映同款"
  },
  {
    "id": "zh_female_xiaoxue_uranus_bigtts",
    "name": "儿童绘本 2.0",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "中文 · 多语种"
  },
  {
    "id": "zh_male_liufei_uranus_bigtts",
    "name": "刘飞 2.0",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "中文 · 多语种"
  },
  {
    "id": "tl_male_ed_uranus_bigtts",
    "name": "Ed",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "菲律宾语"
  },
  {
    "id": "th_male_paran_uranus_bigtts",
    "name": "Paran",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "泰语"
  },
  {
    "id": "en_female_allison_uranus_bigtts",
    "name": "Allison",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "美式英语"
  },
  {
    "id": "ja_female_minimi_uranus_bigtts",
    "name": "Minimi",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "日语"
  },
  {
    "id": "ja_female_bv521_uranus_bigtts",
    "name": "Aoi",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "日语"
  },
  {
    "id": "en_male_bill_jones_corey_uranus_bigtts",
    "name": "Bill",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "fr_male_usseau_uranus_bigtts",
    "name": "Usseau",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "法语"
  },
  {
    "id": "tl_female_annika_uranus_bigtts",
    "name": "Annika",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "菲律宾语"
  },
  {
    "id": "en_female_myra_uranus_bigtts",
    "name": "Myra",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_simba_p1_uranus_bigtts",
    "name": "Simba",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "ko_female_bv546_uranus_bigtts",
    "name": "Momo",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "韩语"
  },
  {
    "id": "id_female_cesna_uranus_bigtts",
    "name": "Cesna",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "ru_female_sophie_uranus_bigtts",
    "name": "Ksenia",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "俄语"
  },
  {
    "id": "th_female_bv568_neutral_uranus_bigtts",
    "name": "Mildred",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "泰语"
  },
  {
    "id": "en_female_stokie_uranus_bigtts",
    "name": "Stokie",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "外语音色",
    "style": "美式英语"
  },
  {
    "id": "mx_female_bv166emotion_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "id_female_phulia_uranus_bigtts",
    "name": "Phulia",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "en_male_jimmy_uranus_bigtts",
    "name": "Jimmy",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_lana_del_rey_kelley_d_p1_uranus_bigtts",
    "name": "Lynn",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "美式英语"
  },
  {
    "id": "en_male_david_uranus_bigtts",
    "name": "David",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "de_male_sven_uranus_bigtts",
    "name": "Sven",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "德语"
  },
  {
    "id": "en_female_dacey_uranus_bigtts",
    "name": "Dacey",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "外语音色",
    "style": "美式英语"
  },
  {
    "id": "en_female_scarlet_p1_uranus_bigtts",
    "name": "Scarlet",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "客服场景",
    "style": "美式英语"
  },
  {
    "id": "vi_female_partner_uranus_bigtts",
    "name": "Partner",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "越南语"
  },
  {
    "id": "id_male_bv160_uranus_bigtts",
    "name": "Rocco",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "es_female_bv084_uranus_bigtts",
    "name": "Gracie",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "西班牙语"
  },
  {
    "id": "en_female_jane_uranus_bigtts",
    "name": "Jane",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "美式英语"
  },
  {
    "id": "es_male_francisc_uranus_bigtts",
    "name": "Francisc",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "西班牙语"
  },
  {
    "id": "id_male_bv164dialogue_uranus_bigtts",
    "name": "Elian",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "印尼语"
  },
  {
    "id": "th_male_angpao_uranus_bigtts",
    "name": "Angpao",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "泰语"
  },
  {
    "id": "id_male_m08_uranus_bigtts",
    "name": "Kyle",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "en_male_joker_uranus_bigtts",
    "name": "Joker",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "美式英语"
  },
  {
    "id": "en_male_michael_kevin_uranus_bigtts",
    "name": "Michael_Kevin",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "mx_female_bv166narrator_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "多语种"
  },
  {
    "id": "en_male_alberto_uranus_bigtts",
    "name": "Alberto",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "id_male_ikbal_uranus_bigtts",
    "name": "Ikbal",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "es_male_dani_uranus_bigtts",
    "name": "Dani",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "西班牙语"
  },
  {
    "id": "en_male_cowboy_john_b_uranus_bigtts",
    "name": "John",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "美式英语"
  },
  {
    "id": "en_male_chandler_p1_uranus_bigtts",
    "name": "Leo",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "美式英语"
  },
  {
    "id": "mx_male_bv165narrator_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "多语种"
  },
  {
    "id": "ja_female_bv523_uranus_bigtts",
    "name": "Lily",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "日语"
  },
  {
    "id": "en_male_jamie_uranus_bigtts",
    "name": "Jamie",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "mx_male_bv165dialogue_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "多语种"
  },
  {
    "id": "es_female_romina_uranus_bigtts",
    "name": "Romina",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "西班牙语"
  },
  {
    "id": "en_male_knightley_uranus_bigtts",
    "name": "Knightley",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "英式英语"
  },
  {
    "id": "id_female_bv161_uranus_bigtts",
    "name": "Clara",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "es_female_ht_mx_f6_uranus_bigtts",
    "name": "Marisol",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "西班牙语"
  },
  {
    "id": "id_male_han_uranus_bigtts",
    "name": "Han",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "en_male_josh_coery_uranus_bigtts",
    "name": "Josiah",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_sharron_uranus_bigtts",
    "name": "Sharron",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "美式英语"
  },
  {
    "id": "pt_female_mari_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "多语种"
  },
  {
    "id": "en_male_josh_uranus_bigtts",
    "name": "Josh",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "美式英语"
  },
  {
    "id": "ar_male_youssef_uranus_bigtts",
    "name": "Youssef",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "阿拉伯语"
  },
  {
    "id": "en_male_brad_pitt_p1_uranus_bigtts",
    "name": "Brad_Pitt",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_hayley_uranus_bigtts",
    "name": "Hayley",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_gollum_uranus_bigtts",
    "name": "Gollum",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "美式英语"
  },
  {
    "id": "en_male_marcus_uranus_bigtts",
    "name": "Marcus",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_ronald_uranus_bigtts",
    "name": "Ronald",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "美式英语"
  },
  {
    "id": "th_female_bv568_angry_uranus_bigtts",
    "name": "Valeria",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "泰语"
  },
  {
    "id": "en_female_rachel_p1_uranus_bigtts",
    "name": "Rachel",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "美式英语"
  },
  {
    "id": "ms_female_qis_uranus_bigtts",
    "name": "Qis",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "马来语"
  },
  {
    "id": "mx_male_marcelo_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "id_female_bv161dialogue_uranus_bigtts",
    "name": "Sylvia",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "ru_male_vlad_uranus_bigtts",
    "name": "Silas",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "俄语"
  },
  {
    "id": "en_female_mel_uranus_bigtts",
    "name": "Mel",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_kevin_uranus_bigtts",
    "name": "Kevin",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "vi_female_wu_uranus_bigtts",
    "name": "Wu",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "越南语"
  },
  {
    "id": "ja_female_bv520_uranus_bigtts",
    "name": "Poppy",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "日语"
  },
  {
    "id": "ar_female_fatma_uranus_bigtts",
    "name": "Fatma",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "阿拉伯语"
  },
  {
    "id": "vi_female_ruan_uranus_bigtts",
    "name": "Ruan",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "越南语"
  },
  {
    "id": "en_male_jidongchuanjiaoshi_uranus_bigtts",
    "name": "Blaze",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "趣味口音",
    "style": "美式英语"
  },
  {
    "id": "es_male_guillem_uranus_bigtts",
    "name": "Guillem",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "西班牙语"
  },
  {
    "id": "en_female_brittney_uranus_bigtts",
    "name": "Brittney",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "id_female_prisma_uranus_bigtts",
    "name": "Prisma",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "印尼语"
  },
  {
    "id": "pt_female_bv530_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "pt_female_bv173narrator_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "多语种"
  },
  {
    "id": "en_male_michael_uranus_bigtts",
    "name": "Hank",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "pt_female_bv173dialogue_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "多语种"
  },
  {
    "id": "en_female_natasha_uranus_bigtts",
    "name": "Natasha",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "pt_male_bv172narrator_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "多语种"
  },
  {
    "id": "id_male_bv160dialogue_uranus_bigtts",
    "name": "Jude",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "id_female_bv161narration_uranus_bigtts",
    "name": "Celeste",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "ko_male_m03_uranus_bigtts",
    "name": "Minho",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "韩语"
  },
  {
    "id": "id_female_bv164_uranus_bigtts",
    "name": "Crew",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "印尼语"
  },
  {
    "id": "ja_female_bv024_uranus_bigtts",
    "name": "Bonnie",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "日语"
  },
  {
    "id": "en_female_zendaya_p1_uranus_bigtts",
    "name": "Zendaya",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_lana_del_rey_parky_s_p1_uranus_bigtts",
    "name": "Ivy",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "客服场景",
    "style": "美式英语"
  },
  {
    "id": "th_female_cake_uranus_bigtts",
    "name": "Cake",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "泰语"
  },
  {
    "id": "mx_female_bv065_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "多语种"
  },
  {
    "id": "es_male_angel_uranus_bigtts",
    "name": "Angel",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "西班牙语"
  },
  {
    "id": "en_male_tim_uranus_bigtts",
    "name": "Tim",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "外语音色",
    "style": "美式英语"
  },
  {
    "id": "en_female_skye_uranus_bigtts",
    "name": "Skye",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_jenny_uranus_bigtts",
    "name": "Jenny",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "th_female_bv568_fear_uranus_bigtts",
    "name": "Iris",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "泰语"
  },
  {
    "id": "vi_female_ling_uranus_bigtts",
    "name": "Ling",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "越南语"
  },
  {
    "id": "ar_female_dina_uranus_bigtts",
    "name": "Dina",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "阿拉伯语（埃及口音）"
  },
  {
    "id": "en_male_valentino_uranus_bigtts",
    "name": "Valentino",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_yangguangjieshuonan_uranus_bigtts",
    "name": "Dylan",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_brittney_pimintel_uranus_bigtts",
    "name": "Zoe",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "美式英语"
  },
  {
    "id": "fr_male_fr_m29_uranus_bigtts",
    "name": "Maurice",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "法语"
  },
  {
    "id": "ja_male_yusuke_uranus_bigtts",
    "name": "Yusuke",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "日语"
  },
  {
    "id": "en_male_alex_uranus_bigtts",
    "name": "Alex",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "th_female_bv568_hate_uranus_bigtts",
    "name": "Valentina",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "泰语"
  },
  {
    "id": "en_male_russell_uranus_bigtts",
    "name": "Russell",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "英式英语"
  },
  {
    "id": "en_male_tom_hiddleston_p1_uranus_bigtts",
    "name": "Tom",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_myra_cmb_uranus_bigtts",
    "name": "Sunny",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "美式英语"
  },
  {
    "id": "th_female_bv568_suprise_uranus_bigtts",
    "name": "Phoebe",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "泰语"
  },
  {
    "id": "mx_male_felipe_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "pt_male_rael_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "多语种"
  },
  {
    "id": "ko_male_shane_uranus_bigtts",
    "name": "Shane",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "韩语"
  },
  {
    "id": "vi_male_wumg_uranus_bigtts",
    "name": "Wumg",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "越南语"
  },
  {
    "id": "en_male_diyuwenrounan_uranus_bigtts",
    "name": "Julian",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "美式英语"
  },
  {
    "id": "ru_female_af07_uranus_bigtts",
    "name": "Amelia",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "俄语"
  },
  {
    "id": "en_male_ryan_uranus_bigtts",
    "name": "Ryan",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "美式英语"
  },
  {
    "id": "ru_male_pavel_uranus_bigtts",
    "name": "Pavel",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "俄语"
  },
  {
    "id": "ja_female_bv522_uranus_bigtts",
    "name": "Hana",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "日语"
  },
  {
    "id": "mx_female_bv166dialogue_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "vi_female_linh_uranus_bigtts",
    "name": "Linh",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "越南语"
  },
  {
    "id": "pt_male_bv172dialogue_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "多语种"
  },
  {
    "id": "ru_female_irinae_uranus_bigtts",
    "name": "Irinae",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "俄语"
  },
  {
    "id": "en_male_godfather_uranus_bigtts",
    "name": "Godfather",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "美式英语"
  },
  {
    "id": "mx_female_leslie_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "it_male_luca_uranus_bigtts",
    "name": "Luca",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "意大利语"
  },
  {
    "id": "ms_male_ham_uranus_bigtts",
    "name": "Ham",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "马来语"
  },
  {
    "id": "fr_female_fr_f47_uranus_bigtts",
    "name": "Camille",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "法语"
  },
  {
    "id": "fr_female_fr_bv078_uranus_bigtts",
    "name": "Simone",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "法语"
  },
  {
    "id": "pt_male_bv531_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "es_male_mariano_uranus_bigtts",
    "name": "Mariano",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "西班牙语"
  },
  {
    "id": "pt_male_bv172_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "mx_male_migu_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "多语种"
  },
  {
    "id": "vi_female_f01507b_uranus_bigtts",
    "name": "Hannah",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "越南语"
  },
  {
    "id": "en_female_nadia_uranus_bigtts",
    "name": "Blair",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_hades_uranus_bigtts",
    "name": "Beau",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_wenrouzhishijieshuonv_uranus_bigtts",
    "name": "Megan",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "客服场景",
    "style": "美式英语"
  },
  {
    "id": "tl_female_hervie_uranus_bigtts",
    "name": "Hervie",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "菲律宾语"
  },
  {
    "id": "th_female_bv568_happy_uranus_bigtts",
    "name": "Zara",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "泰语"
  },
  {
    "id": "pt_female_bv173_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "en_male_valentino_corey_uranus_bigtts",
    "name": "Clark",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "美式英语"
  },
  {
    "id": "pt_male_bv172emotion_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "多语种"
  },
  {
    "id": "th_female_elle_uranus_bigtts",
    "name": "Elle",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "泰语"
  },
  {
    "id": "ms_male_naim_uranus_bigtts",
    "name": "Naim",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "马来语"
  },
  {
    "id": "ko_male_bv545_uranus_bigtts",
    "name": "Jay",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "韩语"
  },
  {
    "id": "ja_male_bv524_uranus_bigtts",
    "name": "Ken",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "日语"
  },
  {
    "id": "mx_male_ht_mx_m012_uranus_bigtts",
    "name": "墨西哥西语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "多语种"
  },
  {
    "id": "id_female_f20_uranus_bigtts",
    "name": "Chloe",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "印尼语"
  },
  {
    "id": "th_female_bv568_sad_uranus_bigtts",
    "name": "Lydia",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "泰语"
  },
  {
    "id": "de_female_bv081_uranus_bigtts",
    "name": "Stella",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "教学场景",
    "style": "德语"
  },
  {
    "id": "id_male_bv160narration_uranus_bigtts",
    "name": "Hugo",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "印尼语"
  },
  {
    "id": "pt_female_bv173emotion_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "it_male_enzo_uranus_bigtts",
    "name": "Enzo",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "意大利语"
  },
  {
    "id": "it_male_enzo2_uranus_bigtts",
    "name": "Enzo2",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "意大利语"
  },
  {
    "id": "ms_male_hazeem_uranus_bigtts",
    "name": "Hazeem",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "马来语"
  },
  {
    "id": "vi_female_hong_uranus_bigtts",
    "name": "Hong",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "越南语"
  },
  {
    "id": "pt_male_martins_uranus_bigtts",
    "name": "巴西葡萄牙语",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "多语种"
  },
  {
    "id": "en_female_xinwenjieshuonv_uranus_bigtts",
    "name": "Kayla",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "角色扮演",
    "style": "美式英语"
  },
  {
    "id": "en_male_bruce_uranus_bigtts",
    "name": "Adrian",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_joanne_uranus_bigtts",
    "name": "Joanne",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "id_male_bv164narration_uranus_bigtts",
    "name": "Ronan",
    "gender": "male",
    "series": "seed-tts-2.0",
    "category": "有声阅读",
    "style": "印尼语"
  },
  {
    "id": "ja_female_shirou_uranus_bigtts",
    "name": "Shirou",
    "gender": "female",
    "series": "seed-tts-2.0",
    "category": "视频配音",
    "style": "日语"
  },
  {
    "id": "zh_male_guozhoudege_moon_bigtts",
    "name": "广州德哥",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-广东口音 · 豆包同款"
  },
  {
    "id": "zh_female_wenroushunv_mars_bigtts",
    "name": "温柔淑女",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 番茄小说同款、豆包同款、剪映同款"
  },
  {
    "id": "zh_female_tiexinnvsheng_mars_bigtts",
    "name": "贴心女声/Candy",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语"
  },
  {
    "id": "zh_male_chunhui_mars_bigtts",
    "name": "广告解说",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_female_yingyujiaoyu_mars_bigtts",
    "name": "Tina老师",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "教学场景",
    "style": "中文,英式英语"
  },
  {
    "id": "zh_female_xinlingjitang_moon_bigtts",
    "name": "心灵鸡汤",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_lanxiaoyang_mars_bigtts",
    "name": "懒音绵宝",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_male_fanjuanqingnian_mars_bigtts",
    "name": "反卷青年",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_male_yuzhouzixuan_moon_bigtts",
    "name": "豫州子轩",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-河南口音 · 豆包同款"
  },
  {
    "id": "zh_male_baqiqingshu_mars_bigtts",
    "name": "霸气青叔",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 番茄小说同款、豆包同款、剪映同款"
  },
  {
    "id": "zh_female_gujie_mars_bigtts",
    "name": "顾姐",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 抖音同款、剪映同款"
  },
  {
    "id": "zh_female_qingchezizi_moon_bigtts",
    "name": "清澈梓梓",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_daimengchuanmei_moon_bigtts",
    "name": "呆萌川妹",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-四川口音 · 豆包同款"
  },
  {
    "id": "zh_male_shaonianzixin_moon_bigtts",
    "name": "少年梓辛/Brayan",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语 · 豆包同款、剪映同款"
  },
  {
    "id": "zh_male_junlangnanyou_emo_v2_mars_bigtts",
    "name": "开心、悲伤、生气、惊讶、恐惧、中性",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "俊朗男友（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_male_beijingxiaoye_emo_v2_mars_bigtts",
    "name": "生气，惊讶，恐惧，激动，冷漠，中性",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "北京小爷（多情感）",
    "style": "中文"
  },
  {
    "id": "zh_male_guangxiyuanzhou_moon_bigtts",
    "name": "广西远舟",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-广西口音 · 豆包同款"
  },
  {
    "id": "zh_female_gaolengyujie_moon_bigtts",
    "name": "高冷御姐",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_linjianvhai_moon_bigtts",
    "name": "邻家女孩",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_wuzetian_mars_bigtts",
    "name": "武则天",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_female_tianxinxiaomei_emo_v2_mars_bigtts",
    "name": "悲伤、恐惧、厌恶、中性",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "甜心小美（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_male_shenyeboke_moon_bigtts",
    "name": "深夜播客 2.0",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "有声阅读",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_silang_mars_bigtts",
    "name": "四郎",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 抖音同款、剪映同款、豆包同款"
  },
  {
    "id": "zh_male_jingqiangkanye_emo_mars_bigtts",
    "name": "开心、生气、惊讶、厌恶、中性",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "京腔侃爷（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_male_dongfanghaoran_moon_bigtts",
    "name": "东方浩然",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_tiancaitongsheng_mars_bigtts",
    "name": "天才童声",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_mengyatou_mars_bigtts",
    "name": "萌丫头/Cutey",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语"
  },
  {
    "id": "zh_male_shenyeboke_emo_v2_mars_bigtts",
    "name": "惊讶、悲伤、中性、厌恶、开心、恐惧、激动、沮丧、冷漠、生气",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "有声阅读",
    "style": "中文 · 猫箱同款"
  },
  {
    "id": "zh_female_shaoergushi_mars_bigtts",
    "name": "少儿故事",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_meilinvyou_emo_v2_mars_bigtts",
    "name": "悲伤，恐惧，中性",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "魅力女友（多情感）",
    "style": "中文"
  },
  {
    "id": "zh_male_wenrouxiaoge_mars_bigtts",
    "name": "温柔小哥",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_tianmeitaozi_mars_bigtts",
    "name": "甜美桃子",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_male_qingyiyuxuan_mars_bigtts",
    "name": "阳光阿辰",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_kailangjiejie_moon_bigtts",
    "name": "开朗姐姐",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_shuangkuaisisi_emo_v2_mars_bigtts",
    "name": "开心，悲伤，生气，惊讶，激动，冷漠，中性",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "爽快思思（多情感）",
    "style": "中文,英式英语"
  },
  {
    "id": "zh_female_sajiaonvyou_moon_bigtts",
    "name": "柔美女友",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款、剪映同款"
  },
  {
    "id": "zh_female_qiaopinvsheng_mars_bigtts",
    "name": "俏皮女声",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_shuangkuaisisi_moon_bigtts",
    "name": "爽快思思/Skye",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语 · 豆包同款"
  },
  {
    "id": "zh_male_aojiaobazong_moon_bigtts",
    "name": "傲娇霸总",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_changtianyi_mars_bigtts",
    "name": "悬疑解说",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "有声阅读",
    "style": "中文 · 剪映同款、抖音同款、豆包同款"
  },
  {
    "id": "zh_male_lengkugege_emo_v2_mars_bigtts",
    "name": "生气、冷漠、恐惧、开心、厌恶、中性、悲伤、沮丧",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "多情感",
    "style": "中文"
  },
  {
    "id": "zh_male_wennuanahu_moon_bigtts",
    "name": "温暖阿虎/Alvin",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语 · 豆包同款"
  },
  {
    "id": "zh_female_cancan_mars_bigtts",
    "name": "灿灿/Shiny",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语"
  },
  {
    "id": "zh_male_jingqiangkanye_moon_bigtts",
    "name": "京腔侃爷/Harmony",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-北京口音,美式英语 · 豆包同款"
  },
  {
    "id": "zh_female_tianmeiyueyue_moon_bigtts",
    "name": "甜美悦悦",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_jieshuoxiaoming_moon_bigtts",
    "name": "解说小明",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_dongmanhaimian_mars_bigtts",
    "name": "亮嗓萌仔",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_wanwanxiaohe_moon_bigtts",
    "name": "湾湾小何",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-台湾口音 · 豆包同款"
  },
  {
    "id": "zh_male_yourougongzi_emo_v2_mars_bigtts",
    "name": "开心、生气、恐惧、厌恶、激动、中性、沮丧",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "优柔公子（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_female_yingtaowanzi_mars_bigtts",
    "name": "樱桃丸子",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 剪映同款、抖音同款、豆包同款"
  },
  {
    "id": "zh_female_wanqudashu_moon_bigtts",
    "name": "湾区大叔",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-广东口音 · 豆包同款"
  },
  {
    "id": "zh_female_popo_mars_bigtts",
    "name": "婆婆",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 剪映同款、抖音同款、豆包同款"
  },
  {
    "id": "zh_male_yuanboxiaoshu_moon_bigtts",
    "name": "渊博小叔",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款、剪映同款"
  },
  {
    "id": "zh_female_peiqi_mars_bigtts",
    "name": "佩奇猪",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 抖音同款、剪映同款、豆包同款"
  },
  {
    "id": "zh_female_qinqienvsheng_moon_bigtts",
    "name": "亲切女声",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_yangguangqingnian_emo_v2_mars_bigtts",
    "name": "开心，悲伤，生气，恐惧，激动，冷漠，中性",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "阳光青年（多情感）",
    "style": "中文"
  },
  {
    "id": "zh_male_ruyayichen_emo_v2_mars_bigtts",
    "name": "开心、悲伤、生气、恐惧、激动、冷漠、中性",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "儒雅男友（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_female_linjuayi_emo_v2_mars_bigtts",
    "name": "中性、愤怒、冷漠、沮丧、惊讶",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "邻居阿姨（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_male_sunwukong_mars_bigtts",
    "name": "猴哥",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_tianmeixiaoyuan_moon_bigtts",
    "name": "甜美小源",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_qingxinnvsheng_mars_bigtts",
    "name": "清新女声",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_female_roumeinvyou_emo_v2_mars_bigtts",
    "name": "开心，悲伤，生气，惊讶，恐惧，厌恶，激动，冷漠，中性",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "柔美女友（多情感）",
    "style": "中文"
  },
  {
    "id": "zh_female_jitangmeimei_mars_bigtts",
    "name": "鸡汤妹妹/Hope",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文,美式英语 · 抖音同款、豆包同款"
  },
  {
    "id": "zh_female_yuanqinvyou_moon_bigtts",
    "name": "撒娇学妹",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款、剪映同款"
  },
  {
    "id": "zh_male_haoyuxiaoge_moon_bigtts",
    "name": "浩宇小哥",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-青岛口音 · 豆包同款"
  },
  {
    "id": "zh_male_naiqimengwa_mars_bigtts",
    "name": "奶气萌娃",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "角色扮演",
    "style": "中文 · 剪映同款、豆包同款"
  },
  {
    "id": "zh_male_yangguangqingnian_mars_bigtts",
    "name": "活力小哥",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_male_linjiananhai_moon_bigtts",
    "name": "邻家男孩",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_yueyunv_mars_bigtts",
    "name": "中文",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "趣味口音",
    "style": "粤语小溏"
  },
  {
    "id": "zh_male_yangguangqingnian_moon_bigtts",
    "name": "阳光青年",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_xionger_mars_bigtts",
    "name": "熊二",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 抖音同款、剪映同款、豆包同款"
  },
  {
    "id": "zh_male_ruyaqingnian_mars_bigtts",
    "name": "儒雅青年",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 番茄小说同款、豆包同款、剪映同款"
  },
  {
    "id": "zh_male_guangzhoudege_emo_mars_bigtts",
    "name": "生气、恐惧、中性",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "广州德哥（多情感）",
    "style": "中文 · 剪映同款"
  },
  {
    "id": "zh_male_qingshuangnanda_mars_bigtts",
    "name": "清爽男大",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_male_qingcang_mars_bigtts",
    "name": "擎苍",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 番茄小说同款、剪映同款、豆包同款、抖音同款"
  },
  {
    "id": "zh_female_gufengshaoyu_mars_bigtts",
    "name": "古风少御",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "zh_male_beijingxiaoye_moon_bigtts",
    "name": "北京小爷",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-北京口音 · 豆包同款"
  },
  {
    "id": "zh_female_meilinvyou_moon_bigtts",
    "name": "魅力女友",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款、剪映同款"
  },
  {
    "id": "zh_female_meituojieer_moon_bigtts",
    "name": "妹坨洁儿",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-长沙口音 · 豆包同款、剪映同款"
  },
  {
    "id": "zh_male_zhoujielun_emo_v2_mars_bigtts",
    "name": "双节棍小哥",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文-台湾口音 · 抖音同款、剪映同款、豆包同款"
  },
  {
    "id": "zh_female_wenrouxiaoya_moon_bigtts",
    "name": "温柔小雅",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文 · 豆包同款"
  },
  {
    "id": "zh_female_zhixingnvsheng_mars_bigtts",
    "name": "知性女声",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "中文"
  },
  {
    "id": "en_male_jackson_mars_bigtts",
    "name": "Jackson",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "multi_female_shuangkuaisisi_moon_bigtts",
    "name": "はるこ（晴子）/Esmeralda",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "日语,西语"
  },
  {
    "id": "en_female_anna_mars_bigtts",
    "name": "Anna",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "英式英语"
  },
  {
    "id": "en_male_adam_mars_bigtts",
    "name": "Adam",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_candice_emo_v2_mars_bigtts",
    "name": "深情、愤怒、ASMR、对话/闲聊、兴奋、愉悦、中性、温暖",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_female_amanda_mars_bigtts",
    "name": "Amanda",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "美式英语"
  },
  {
    "id": "en_male_smith_mars_bigtts",
    "name": "Smith",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "英式英语"
  },
  {
    "id": "multi_female_gaolengyujie_moon_bigtts",
    "name": "あけみ（朱美）",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "日语"
  },
  {
    "id": "multi_male_wanqudashu_moon_bigtts",
    "name": "ひろし（広志）/Roberto",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "日语,西语"
  },
  {
    "id": "multi_male_jingqiangkanye_moon_bigtts",
    "name": "かずね（和音）/JavierorÁlvaro",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "日语,西语"
  },
  {
    "id": "en_male_dryw_mars_bigtts",
    "name": "Dryw",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "英语"
  },
  {
    "id": "en_female_sarah_mars_bigtts",
    "name": "Sarah",
    "gender": "female",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "英语"
  },
  {
    "id": "multi_zh_male_youyoujunzi_moon_bigtts",
    "name": "ひかる（光）",
    "gender": "male",
    "series": "seed-tts-1.0",
    "category": "通用场景",
    "style": "日语"
  }
] as const
