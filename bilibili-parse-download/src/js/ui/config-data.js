import { store } from '@/js/store'

const config = {
    base_api: 'https://api.injahow.cn/bparse/',
    request_type: 'auto',
    format: 'mp4',
    host_key: '0',
    replace_force: '0',
    download_type: 'web',
    batch_download_type: 'rpc',
    filename_template: '',
    // rpc
    rpc_domain: 'http://localhost',
    rpc_port: '16800',
    rpc_token: '',
    rpc_path: '/jsonrpc',
    rpc_dir: '',
    // aria2
    aria2c_connection_level: 'min',
    aria2c_addition_parameters: '',
    ariang_host: 'http://ariang.injahow.cn/',
    ariang_dir: '',
    download_api: 'http://localhost:16880/download',
    download_api_secret: '',
    auto_download: '0',
    video_quality: '0',
    danmaku_speed: '15',
    danmaku_fontsize: '22',
    show_ui_timeout: '8',
    show_ui_confirm: '0',
    show_ui_confirm_load_force: '0',
    show_motrix_confirm: '0',
    show_motrix_confirm_open_auto: '0',
    video_list_auto_scroll_load: '0'
}

const defaultConfig = Object.assign({}, config) // 浅拷贝
// 差量保存配置，供设置面板和批量下载弹窗共用
function saveConfig() {
    const config_str = {}
    for (const key in defaultConfig) {
        if (config[key] !== defaultConfig[key]) {
            config_str[key] = config[key]
        }
    }
    store.set('config_str', JSON.stringify(config_str))
}

const hostMap = {
    local: document.head.innerHTML.match(/up[\w-]+\.bilivideo\.com/)?.[0] || '未发现本地CDN',
    bd: 'upos-sz-mirrorbd.bilivideo.com',
    ks3: 'upos-sz-mirrorks3.bilivideo.com',
    ks3b: 'upos-sz-mirrorks3b.bilivideo.com',
    ks3c: 'upos-sz-mirrorks3c.bilivideo.com',
    ks32: 'upos-sz-mirrorks32.bilivideo.com',
    kodo: 'upos-sz-mirrorkodo.bilivideo.com',
    kodob: 'upos-sz-mirrorkodob.bilivideo.com',
    cos: 'upos-sz-mirrorcos.bilivideo.com',
    cosb: 'upos-sz-mirrorcosb.bilivideo.com',
    bos: 'upos-sz-mirrorbos.bilivideo.com',
    wcs: 'upos-sz-mirrorwcs.bilivideo.com',
    wcsb: 'upos-sz-mirrorwcsb.bilivideo.com',
    /* 不限CROS, 限制UA */
    hw: 'upos-sz-mirrorhw.bilivideo.com',
    hwb: 'upos-sz-mirrorhwb.bilivideo.com',
    upbda2: 'upos-sz-upcdnbda2.bilivideo.com',
    upws: 'upos-sz-upcdnws.bilivideo.com',
    uptx: 'upos-sz-upcdntx.bilivideo.com',
    uphw: 'upos-sz-upcdnhw.bilivideo.com',
    js: 'upos-tf-all-js.bilivideo.com',
    hk: 'cn-hk-eq-bcache-01.bilivideo.com',
    akamai: 'upos-hz-mirrorakam.akamaized.net'
}

const videoQualityMap = {
    127: '8K 超高清',
    120: '4K 超高清',
    116: '1080P 60帧',
    112: '1080P 高码率',
    80: '1080P 高清',
    74: '720P 60帧',
    64: '720P 准高清',
    48: '720P 高清(MP4)',
    32: '480P 清晰',
    16: '360P 流畅'
}

export {
    config,
    defaultConfig,
    saveConfig,
    hostMap,
    videoQualityMap
}
