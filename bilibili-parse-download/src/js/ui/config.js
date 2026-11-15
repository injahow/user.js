import { auth } from '@/js/auth'
import { check } from '@/js/check'
import { store } from '@/js/store'
import { Message, MessageBox } from '@/js/ui/message'
import { scroll } from '@/js/ui/scroll'
import { ajax } from '@/js/utils/ajax'
import { Download } from '@/js/utils/download'
import { player } from '@/js/utils/player'

import config_html from '@/html/config.html'
import { config, defaultConfig, saveConfig, hostMap, videoQualityMap } from './config-data'

let help_clicked = false

const config_functions = {
    save_config() {
        let old_config
        try {
            old_config = JSON.parse(store.get('config_str'))
        } catch (err) {
            old_config = {}
        } finally {
            old_config = {
                ...defaultConfig,
                ...old_config
            }
        }
        // 差量保存
        saveConfig()

        // 判断重新请求 todo: auth
        for (const key of ['base_api', 'format', 'video_quality']) {
            if (config[key] !== old_config[key]) {
                $('#video_download').hide()
                $('#video_download_2').hide()
                break
            }
        }
        if (config.host_key !== old_config.host_key) {
            check.refresh()
            $('#video_url').attr('href', '#')
            $('#video_url_2').attr('href', '#')
        }
        // 选择 AriaNg 或修改 RPC 配置时，提示打开控制台并同步配置
        const useAriang = config.download_type === 'ariang'
        const rpcChanged = config.rpc_domain !== old_config.rpc_domain
        const downloadTypeChanged = config.download_type !== old_config.download_type
        if (useAriang && (rpcChanged || downloadTypeChanged)) {
            MessageBox.confirm(
                '已选择 AriaNg 下载方式，是否打开 AriaNg 控制台并同步 RPC 配置？',
                () => {
                    Download.open_ariang({
                        domain: config.rpc_domain,
                        port: config.rpc_port,
                        path: config.rpc_path,
                        token: config.rpc_token
                    })
                }
            )
        }
        // 更新弹幕设置
        for (const key of ['danmaku_speed', 'danmaku_fontsize']) {
            if (config[key] !== old_config[key]) {
                player.danmaku.config()
                break
            }
        }
        // todo

        // 关闭
        $('#bp_config').hide()
        $('#bp_config').css('opacity', 0)
        scroll.show()
    },
    reset_config() {
        for (const key in defaultConfig) {
            config[key] = defaultConfig[key]
            $(`#${key}`).val(defaultConfig[key])
        }
    },
    show_help() {
        if (help_clicked) {
            Message.miaow()
            return
        }
        help_clicked = true
        ajax({
            url: `${config.base_api}${(config.base_api.endsWith('/') ? '' : '/')}auth/?act=help`,
            dataType: 'text',
        }).then(res => {
            if (res) {
                MessageBox.alert(res)
            } else {
                Message.warning('获取失败')
            }
        }).finally(() => {
            help_clicked = false
        })
    },
    show_login() {
        auth.login('1')
    },
    show_login_2() {
        auth.login('0')
    },
    show_logout() {
        auth.logout()
    },
    ariang_sync_config() {
        const rpc = {
            domain: config.rpc_domain,
            port: config.rpc_port,
            path: config.rpc_path,
            token: config.rpc_token
        }

        const ariang_window = window.bp_aria2_window
        if (ariang_window && !ariang_window.closed) {
            ariang_window.location.href = config.ariang_host + Download.get_ariang_set_hash(rpc)
            Message.info('已同步配置')
            return
        }

        Download.open_ariang(rpc)
    }
}

function initConfig(el) {

    // 注入 host_key_options
    let options = '<option value="0">关闭</option>'
    for (const k in hostMap) {
        options += `<option value="${k}">${hostMap[k]}</option>`
    }
    // config_html 是 ESM 导入绑定，不能赋值；用局部变量拼接模板
    let config_html_str = config_html.replace('{{host_key_options}}', options)
    // 注入 video_quality_options
    options = '<option value="0">与播放器相同</option>'
    for (const k in videoQualityMap) {
        options += `<option value="${k}">${videoQualityMap[k]}</option>`
    }
    config_html_str = config_html_str.replace('{{video_quality_options}}', options)

    if (el && !!$(el)[0]) {
        $(el).append(config_html_str)
    } else {
        $('body').append(config_html_str)
    }
    // 设置项帮助：悬停显示 title，点击显示 MessageBox
    $('#bp_config').on('click', '.bp-label-help', function (event) {
        event.preventDefault()
        if (this.id === 'auth_help') {
            MessageBox.confirm('进行授权之后在远程请求时拥有用户账号原有的权限，例如能够获取用户已经付费或承包的番剧，是否需要授权？', () => {
                auth.login()
            })
            return
        }
        const help = $(this).attr('title')
        if (help) {
            MessageBox.alert(help)
        }
    })

    // ui事件
    const tabLinks = document.querySelectorAll('#bp_config .tab-link')
    const panels = document.querySelectorAll('#bp_config .tab-panel')
    const showTab = (id) => {
        panels.forEach(p => p.style.display = 'none');
        document.querySelectorAll('#bp_config .tab-link').forEach(t => t.classList.remove('active'))
        const panel = document.querySelector(`#bp_config .tab-panel[data-id="${id}"]`)
        if (panel) panel.style.display = 'block'
        const link = document.querySelector(`#bp_config .tab-link[data-tab="${id}"]`)
        if (link) link.classList.add('active')
    }
    tabLinks.forEach(link => {
        link.addEventListener('click', () => {
            const tabId = link.getAttribute('data-tab')
            showTab(tabId)
        })
    })
    // 默认显示基础设置
    showTab('basic')

    // 同步数据
    const config_str = store.get('config_str')
    try {
        const old_config = JSON.parse(config_str)
        for (const key in old_config) {
            if (Object.hasOwnProperty.call(config, key)) {
                config[key] = old_config[key]
            }
        }
    } catch {
        console.log('初始化脚本配置')
        store.set('config_str', '{}')
    }
    // 函数绑定
    for (const key in config) {
        $(`#${key}`).on('input', e => {
            config[key] = e.delegateTarget.value
        })
    }
    for (const k in config_functions) {
        const e = $(`#${k}`)[0] // a | button
        !!e && (e.onclick = config_functions[k])
    }
    // 渲染数据
    for (const key in config) {
        $(`#${key}`).val(config[key])
    }

    window.onbeforeunload = () => {
        // todo
        const bp_aria2_window = window.bp_aria2_window
        if (bp_aria2_window && !bp_aria2_window.closed) {
            bp_aria2_window.close()
        }
    }
}

export {
    config,
    hostMap,
    videoQualityMap,
    initConfig,
    saveConfig
}
