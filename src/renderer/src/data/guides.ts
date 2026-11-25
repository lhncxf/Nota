export interface GuideSection {
  id: string
  title: string
  summary: string
  items: { title: string; description: string }[]
}

export const guideSections: GuideSection[] = [
  {
    id: 'home',
    title: '知识库首页',
    summary: '打开 Nota 后从首页继续最近的工作，或快速开始新记录。',
    items: [
      { title: '快速开始', description: '首页提供新建笔记、每日笔记和按名称快速打开入口，并展示今天的日期。' },
      { title: '最近编辑与概览', description: '最近编辑列表可直接继续打开笔记；知识库概览显示笔记、文件夹、附件数量和最近一周的编辑情况。' }
    ]
  },
  {
    id: 'writing',
    title: '写作与编辑',
    summary: '以 Markdown 为基础，编辑与排版预览并排工作。',
    items: [
      { title: 'Markdown 编辑器', description: '使用 CodeMirror 编辑 Markdown，支持语法高亮、自动补全、搜索与替换。内容会自动保存，也可用 ⌘S 立即保存。工具栏可插入文字格式、六级标题、列表、任务清单、代码块、链接、图片、表格、提示块、公式和 Mermaid 图表。' },
      { title: '实时预览与布局', description: '预览支持代码高亮、行号、代码复制、表格、引用、GitHub 风格提示块、数学公式和 Mermaid 图表。可调整编辑器与预览的位置，并同步滚动。' },
      { title: '格式与专注写作', description: '⌘B 加粗、⌘I 斜体；Tab 插入两个空格。专注模式会收起侧栏和预览，并将当前编辑行保持在视口中央。' },
      { title: '图片与附件', description: '可粘贴或拖入图片，亦可通过附件选择器插入文件。附件保存在笔记库的 assets 目录；图片支持放大查看、缩放、拖动和前后切换。' },
      { title: '媒体与文档预览', description: '预览中可播放常见视频与音频；PDF 在应用内查看并记忆阅读页码，EPUB 支持目录、翻页、搜索、字号调整和阅读位置记忆。图片及视频可用链接参数设置宽高、裁切和位置。' },
      { title: '链接与引用', description: '粘贴网址会尝试读取网页标题并生成 Markdown 链接；预览中的外部网页可在应用内窗口打开。侧栏可查看当前笔记的大纲、属性和反向链接。' },
      { title: '笔记属性', description: '通过属性面板维护 Markdown Frontmatter；属性变更会自动写回当前笔记。' }
    ]
  },
  {
    id: 'organize',
    title: '整理与查找',
    summary: '用文件夹、标签、收藏和搜索管理整个笔记库。',
    items: [
      { title: '文件与文件夹', description: '侧栏文件树支持新建、重命名、复制、移动、收藏、锁定和删除，也支持拖放整理及在 Finder 中定位。删除的内容进入回收站，可还原或永久删除。' },
      { title: '标签、收藏与大纲', description: '侧栏可浏览全库标签、固定常用笔记、查看当前笔记标题大纲、属性及反向链接。文件树支持全部展开或收起。' },
      { title: '多标签页', description: '同时打开多篇笔记，可切换、拖动排序、关闭当前/其他/右侧/全部标签。退出后会恢复上次打开的标签页。' },
      { title: '快速打开与全文搜索', description: '⌘O 按名称快速定位笔记；⌘⇧K 搜索笔记全文。搜索结果可跳转到匹配内容，并在编辑器中高亮和继续查找。' },
      { title: '版本历史', description: '保存笔记时自动创建完整快照，每篇笔记最多保留 50 个版本。可在编辑器历史面板查看并恢复，也可在设置中清理单篇或全部历史。' },
      { title: '回收站与附件清理', description: '回收站支持还原、单项永久删除和清空。设置中的附件管理可查看附件、筛选未引用附件，并删除未被笔记引用的文件。' }
    ]
  },
  {
    id: 'daily',
    title: '每日记录与模板',
    summary: '从空白笔记、模板或日历开始记录。',
    items: [
      { title: '每日笔记', description: '⌘D 打开今天的日记；日历可按日期跳转并标示已有记录。每日笔记按日期保存在笔记库的 .daily 目录。' },
      { title: '模板选择器', description: '新建笔记时可选择模板，也可以创建或删除模板。模板适合复用会议记录、读书笔记等固定结构，文件保存在笔记库的 .templates 目录。' }
    ]
  },
  {
    id: 'tools',
    title: '素材、导出与保护',
    summary: '把素材带入笔记，并管理导出与访问保护。',
    items: [
      { title: '素材中心', description: '配置 Unsplash、Pexels 或 Pixabay 的 API 密钥后，可搜索图片和视频并下载到笔记库。密钥保存在本地设置中。' },
      { title: '导出', description: '可将当前笔记导出为 HTML 或 PDF 文件。' },
      { title: '笔记锁定', description: '设置密码后可锁定笔记或文件夹，访问时需要验证。重置密码会解除所有锁定项。' },
      { title: '应用内浏览器', description: '预览外部网页时会打开独立的应用内窗口。设置中可清除该浏览器的 Cookie、本地存储和缓存。' }
    ]
  },
  {
    id: 'settings',
    title: '设置与快捷键',
    summary: '外观、存储和常用操作都可从设置与标题栏调整。',
    items: [
      { title: '外观', description: '设置浅色、深色或跟随系统主题，并调整编辑器字号。界面文字为中文。' },
      { title: '笔记库存储', description: '可选择自定义笔记库位置，或恢复默认 iCloud 位置。笔记、附件、每日笔记、模板、回收站和历史记录随笔记库存放。' },
      { title: '常用快捷键', description: '⌘N 新建笔记；⌘S 保存；⌘D 每日笔记；⌘O 快速打开；⌘F 编辑器查找；⌘⇧K 全文搜索；⌘⇧F 专注模式；⌘P 设置；⌘\\ 显示或隐藏侧栏；Esc 退出专注模式。浮层也可用界面上的关闭按钮退出。' },
      { title: '标题栏入口', description: '标题栏提供素材中心、回收站、设置、每日笔记和专注模式入口。也可从侧栏创建笔记或在指定文件夹中新建。' }
    ]
  }
]
