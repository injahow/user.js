import { downloadFilename } from './filename'
import { config, saveConfig, videoQualityMap } from '../ui/config-data'
import { Message, MessageBox } from '../ui/message'
import { ajax } from './ajax'
import { api } from './api'
import { video } from './video'
import { JSZip } from './runtime-lib'
import { ffmpeg } from './ffmpeg'
import { downloadBlob, downloadBlobURL, getSignData, prettyBytes } from './common'

function download_all() {

    const defaultMethod = config.batch_download_type === 'ariang' ? 'ariang' : 'rpc'

    const vb = video.base()
    const [q, total] = [
        video.get_quality().q,
        vb.total()
    ]

    const get_visible_option_inputs = () => $('input[name="option_video"]').filter(function () {
        const option = $(this).closest('.dl-option')
        return !option.hasClass('dl-hidden') && option.css('display') !== 'none'
    })

    $('body').on('click', 'input[name="option_video"]', function (event) {
        if ($(this).is(':checked')) {
            $(this).parent().css('color', 'rgba(0,0,0,1)')
        } else {
            $(this).parent().css('color', 'rgba(0,0,0,0.5)')
        }
        if (event.ctrlKey || event.altKey) {
            const visible_options = get_visible_option_inputs()
            const current_index = visible_options.index(event.target)
            if (current_index === -1) {
                return
            }
            if (event.target.checked) {
                const previous_checked = visible_options.slice(0, current_index).filter(':checked').last()
                const start_index = previous_checked.length ? visible_options.index(previous_checked[0]) : 0
                visible_options.slice(start_index, current_index)
                    .prop('checked', true)
                    .parent().css('color', 'rgba(0,0,0,1)')
            } else {
                const previous_unchecked = visible_options.slice(0, current_index).filter(':not(:checked)').last()
                const start_index = previous_unchecked.length ? visible_options.index(previous_unchecked[0]) : 0
                visible_options.slice(start_index, current_index)
                    .prop('checked', false)
                    .parent().css('color', 'rgba(0,0,0,0.5)')
            }
        }
    })

    let video_html = ''
    for (let i = 0; i < total; i++) {
        video_html += '' +
            `<div class="dl-option"><label for="option_${i}"><div style="color:rgba(0,0,0,0.5);">
                <input type="checkbox" id="option_${i}" name="option_video" value="${i}">
                P${i + 1} ${vb.title(i + 1)}
            </div></label><hr></div>`
    }

    const quality_support = video.get_quality_support()
    let option_support_html = ''
    for (const item of quality_support) {
        option_support_html += `<option value="${item}">${videoQualityMap[item]}</option>`
    }
    const msg = '' +
        `<div style="margin:2% 0;">
            <label>视频格式:</label>
            <select id="dl_format">
                <option value="mp4" selected>MP4</option>
                <option value="flv">FLV</option>
                <option value="dash">DASH</option>
            </select>
            &nbsp;&nbsp;无法设置MP4清晰度
        </div>
        <div style="margin:2% 0;">
            <label>视频质量:</label>
            <select id="dl_quality">
                ${option_support_html}
            </select>
        </div>
        <div style="margin:2% 0;">
            <label>下载内容:</label>
            <span style="color:rgba(0,0,0,1);">
                <input type="checkbox" id="dl_video" name="dl_option" checked="checked">
                <label for="dl_video">视频</label>
            </span>
            <span style="color:rgba(0,0,0,1);">
                <input type="checkbox" id="dl_audio" name="dl_option" checked="checked">
                <label for="dl_audio">音频</label>
            </span>
            <span style="color:rgba(0,0,0,0.5);">
                <input type="checkbox" id="dl_subtitle" name="dl_option">
                <label for="dl_subtitle">字幕</label>
            </span>
            <span style="color:rgba(0,0,0,0.5);">
                <input type="checkbox" id="dl_danmaku" name="dl_option">
                <label for="dl_danmaku">弹幕</label>
            </span><br/>
            <small>提示：下载音频需要修改视频格式为DASH</small>
        </div>
        <div style="margin:2% 0;">
            <label>下载方式:</label>
            <select id="dl_method">
                <option value="rpc"${defaultMethod === 'rpc' ? ' selected' : ''}>RPC接口</option>
                <option value="ariang"${defaultMethod === 'ariang' ? ' selected' : ''}>AriaNg</option>
            </select>
        </div>
        <div style="margin:2% 0;">
            <label>保存目录:</label>
            <input id="dl_rpc_dir" placeholder="${(defaultMethod === 'ariang' ? config.ariang_dir : config.rpc_dir) || '为空使用默认目录'}" style="width:80%;"/>
        </div>
        <b>
            <span style="color:red;">请勿频繁下载，可能触发风控导致不可再下载！</span>
        </b><br />
        <div id="dl_list" style="height:240px;width:100%;overflow:auto;background:rgba(0,0,0,0.1);">
            ${video_html}
        </div>
        <div style="margin:2% 0;display:flex;align-items:center;gap:8px;">
            <input id="dl_filter" placeholder="筛选分P标题..." style="flex:1;" />
            <button id="checkbox_btn">全选</button>
        </div>`

    MessageBox.confirm(msg, () => {
        // 获取参数
        const [dl_video, dl_audio, dl_subtitle, dl_danmaku, dl_format, dl_quality, dl_method, dl_rpc_dir] = [
            $('#dl_video').is(':checked'),
            $('#dl_audio').is(':checked'),
            $('#dl_subtitle').is(':checked'),
            $('#dl_danmaku').is(':checked'),
            $('#dl_format').val(),
            $('#dl_quality').val() || q,
            $('#dl_method').val() === 'ariang' ? 'ariang' : 'rpc',
            $('#dl_rpc_dir').val()
        ]
        // video_tasks
        const video_tasks = []
        for (let i = 0; i < total; i++) {
            if (!$(`input#option_${i}`).is(':checked')) {
                continue
            }
            const p = i + 1
            video_tasks.push({
                cid: vb.cid(p),
                p: p,
                q: dl_quality,
                format: dl_format,
                filename: downloadFilename(vb, config.filename_template, p),
                dl_video,
                dl_audio,
                rpc_dir: dl_rpc_dir
            })
        }

        if (dl_video || dl_audio) {
            // 1.下载视频或音频
            if (dl_method === 'rpc' && config.show_motrix_confirm !== '0') {
                // 检查 Motrix 状态
                checkMotrixRunningBeforeExecute(() => {
                    download_videos([...video_tasks], 0, [], dl_method)
                })
            } else {
                download_videos([...video_tasks], 0, [], dl_method)
            }
        }

        if (dl_subtitle) {
            // 2.下载字幕
            if (video_tasks.length === 1) {
                download_subtitle_vtt(video_tasks[0].p, video_tasks[0].filename)
            } else {
                download_subtitle_vtt_zip([...video_tasks], new JSZip())
            }
        }

        if (dl_danmaku) {
            // 3.下载弹幕
            if (video_tasks.length === 1) {
                download_danmaku_ass(video_tasks[0].cid, video_tasks[0].filename)
            } else {
                download_danmaku_ass_zip([...video_tasks], new JSZip())
            }
        }
    })

    // 切换批量下载方式时立即持久化，并同步保存目录提示
    const update_dl_dir_placeholder = () => {
        const method = $('#dl_method').val()
        const dir = method === 'ariang' ? config.ariang_dir : config.rpc_dir
        $('#dl_rpc_dir').attr('placeholder', dir || '为空使用默认目录')
    }
    $('#dl_method').on('change', function () {
        const method = $(this).val() === 'ariang' ? 'ariang' : 'rpc'
        config.batch_download_type = method
        saveConfig()
        update_dl_dir_placeholder()
    })

    // 筛选下载列表
    $('#dl_filter').on('input', function () {
        const keyword = $(this).val().trim().toLowerCase()
        $('#dl_list .dl-option').each(function () {
            const matched = !keyword || $(this).text().toLowerCase().includes(keyword)
            $(this).toggleClass('dl-hidden', !matched).toggle(matched)
        })
    })

    // 全选当前筛选后的列表
    $('#checkbox_btn').on('click', () => {
        const visible_options = get_visible_option_inputs()
        if (!visible_options.length) {
            return
        }
        const checked = visible_options.filter(':checked').length !== visible_options.length
        visible_options.prop('checked', checked)
        visible_options.parent().css('color', checked ? 'rgb(0,0,0)' : 'rgba(0,0,0,0.5)')
    })

    // 处理默认值
    $('#dl_format').val(config.format)
    $('#dl_quality').val(q)
    const dl_format_change_evt = (format) => {
        if (format === 'dash') {
            $('#dl_audio').prop('checked', true).parent().css('color', 'rgba(0,0,0,1)')
            $('#dl_audio').prop('disabled', false)
        } else {
            $('#dl_audio').prop('checked', false).parent().css('color', 'rgba(0,0,0,0.5)')
            $('#dl_audio').prop('disabled', true)
        }
    }
    dl_format_change_evt(config.format)

    // 绑定操作事件
    $('body').on('change', '#dl_format', function () {
        const format = $(this).val()
        dl_format_change_evt(format)
    })

    // 处理input颜色
    $('body').on('click', 'input[name="dl_option"]', function () {
        if ($(this).is(':checked')) {
            $(this).parent().css('color', 'rgba(0,0,0,1)')
        } else {
            $(this).parent().css('color', 'rgba(0,0,0,0.5)')
        }
    })

    if (config.video_list_auto_scroll_load !== '0') {
        // 滚动加载，避免视频列表显示不全
        let h = $('#playlist-video-action-list')[0]?.scrollHeight
        if (!h) {
            return
        }
        let timer1 = null, timer2 = null, show_info = true
        let old_h = h, change_count = 0, not_change_count = 0, load_down = true
        timer1 = setInterval(() => {
            if (load_down) {
                $('#playlist-video-action-list').scrollTop($('#playlist-video-action-list')[0].scrollHeight)
            } else {
                $('#playlist-video-action-list').scrollTop(0)
            }
            load_down = !load_down
            if (not_change_count > 12) {
                clearInterval(timer1)
            }
        }, 1500)
        timer2 = setInterval(() => {
            h = $('#playlist-video-action-list')[0].scrollHeight
            if (h > old_h) {
                !change_count && MessageBox.confirm('正在加载视频列表，请稍后...', null, () => {
                    clearInterval(timer1)
                    clearInterval(timer2)
                })
                change_count++
                not_change_count = 0
            } else {
                not_change_count++
            }
            old_h = h
            if (not_change_count > 12) {
                clearInterval(timer1)
                clearInterval(timer2)
                if (change_count > 0) {
                    Message.info('视频列表加载结束')
                    download_all()
                }
            }
        }, 500)
    }
}



/**
 * rpc
 */
function download_videos_rpc(videos, method) {
    if (method === 'rpc') {
        download_rpc_post_all(videos)
    } else if (method === 'ariang') {
        download_rpc_ariang(...videos)
    } else {
        Message.error('未知下载方式: ' + method)
    }
}

/**
 * 批量下载视频或音频，递归请求
 * @param {Array<Object>} video_tasks - 视频任务列表，每个任务包含视频参数（如 p, q, format, filename, rpc_dir, dl_video, dl_audio）
 * @param {number} [i=0] - 当前处理的视频任务索引，递归时递增
 * @param {Array<Object>} [videos=[]] - 已收集待下载的视频/音频信息
 * @param {'rpc'|'ariang'} [downloadType='rpc'] - 下载方式
 * @returns
 */
function download_videos(video_tasks, i = 0, videos = [], downloadType = 'rpc') {

    if (!video_tasks.length) {
        return
    }

    if (i >= video_tasks.length) {
        // 兜底处理，确认videos已清空
        if (videos.length > 0) {
            download_videos_rpc(videos, downloadType)
            videos.length = 0
        }
        MessageBox.alert('批量下载执行结束！')
        return
    }

    const task = video_tasks[i]
    const msg = `第${i + 1}（${i + 1}/${video_tasks.length}）个视频`
    MessageBox.alert(`${msg}：获取中...`)

    const success = res => {

        setTimeout(() => {
            download_videos(video_tasks, i + 1, videos, downloadType)
        }, 4000)

        if (res.code) {
            return
        }

        Message.success('请求成功' + (res.times ? `<br/>今日剩余请求次数${res.times}` : ''))
        MessageBox.alert(`${msg}：获取成功！`)

        const [url, rpcMethod, video_url, audio_url] = [
            res.url,
            downloadType,
            res.video,
            res.audio
        ]

        if (task.format === 'dash') { // 处理dash
            if (task.dl_video) {
                videos.push({
                    url: video_url,
                    filename: task.filename + format(video_url),
                    rpc_dir: task.rpc_dir
                })
            }
            if (task.dl_audio) {
                videos.push({
                    url: audio_url,
                    filename: task.filename + '.m4a',
                    rpc_dir: task.rpc_dir
                })
            }
        } else {
            videos.push({
                url: url,
                filename: task.filename + format(url),
                rpc_dir: task.rpc_dir
            })
        }

        if (rpcMethod === 'rpc') {
            if (videos.length > 3) {
                download_videos_rpc(videos, rpcMethod)
                videos.length = 0
            }
        } else if (rpcMethod === 'ariang') {
            download_videos_rpc(videos, rpcMethod)
            videos.length = 0
        }
    }

    const error = () => {
        download_videos(video_tasks, i + 1, videos, downloadType)
    }

    api.get_urls(task.p, task.q, task.format, success, error)
}

function get_rpc_post(data) { // [...{ url, filename, rpc_dir }]
    if (!Array.isArray(data)) {
        data = data && typeof data === 'object' ? [data] : []
    }
    const rpc = {
        domain: config.rpc_domain,
        port: config.rpc_port,
        path: config.rpc_path || '/jsonrpc',
        token: config.rpc_token,
        dir: config.rpc_dir
    }

    return {
        url: `${rpc.domain}:${rpc.port}${rpc.path}`,
        type: 'POST',
        dataType: 'json',
        data: JSON.stringify(data.map(({ url, filename, rpc_dir }) => {

            const param = {
                out: filename,
                header: [
                    `User-Agent: ${window.navigator.userAgent}`,
                    `Referer: ${window.location.href}`
                ]
            }

            if (rpc_dir || rpc.dir) {
                param.dir = rpc_dir || rpc.dir
            }

            return {
                id: window.btoa(`BParse_${Date.now()}_${Math.random()}`),
                jsonrpc: '2.0',
                method: 'aria2.addUri',
                params: [
                    ...(rpc.token ? [`token:${rpc.token}`] : []),
                    [url],
                    param
                ]
            }
        }))
    }
}

function checkMotrixRunning(callback) {
    const rpc = {
        domain: config.rpc_domain,
        port: config.rpc_port,
        path: config.rpc_path,
        token: config.rpc_token
    }
    // 设置 1s 超时
    const controller = new AbortController()
    const id = setTimeout(() => controller.abort(), 1e3)
    fetch(`${rpc.domain}:${rpc.port}${rpc.path}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            id: 'bp_aria2_rpc',
            jsonrpc: '2.0',
            method: 'aria2.getGlobalStat',
            params: rpc.token ? [`token:${rpc.token}`] : []
        }),
        signal: controller.signal
    }).then(res => {
        callback(res.ok)
    }).catch(() => {
        callback(false)
    }).finally(() => {
        clearTimeout(id)
    })
}

function handleMotrixNotRunning(execDownload) {
    const MAX_WAIT_TIME = 10000  // 最大等待时间：10秒
    const CHECK_INTERVAL = 500   // 每 500ms 检查
    let startTime = Date.now()
    let pollTimer = null
    let hasConfirmed = false     // 是否已弹窗或自动启动
    let hasDownloaded = false    // 防止重复发送任务
    function stopPolling() {
        if (pollTimer) {
            clearInterval(pollTimer)
            pollTimer = null
        }
    }

    function sendDownload() {
        if (!hasDownloaded) {
            execDownload && execDownload()
            hasDownloaded = true
        }
        stopPolling()
    }

    function cancelDownload() {
        stopPolling()
        Message.info('下载已取消')
    }

    function startPolling() {
        pollTimer = setInterval(() => {
            const elapsed = Date.now() - startTime

            if (elapsed > MAX_WAIT_TIME) {
                stopPolling()
                if (!hasDownloaded) {
                    Message.error('连接超时：Motrix 启动失败或未响应')
                }
                return
            }

            checkMotrixRunning((running) => {
                if (running && !hasDownloaded) {
                    sendDownload()
                    Message.success('已连接到 Motrix，任务已发送')
                }
            })
        }, CHECK_INTERVAL)
    }
    // 自动启动
    if (config.show_motrix_confirm_open_auto === '1') {
        window.open('motrix://')
        hasConfirmed = true
        startPolling()
        return
    }
    // 弹窗确认
    MessageBox.confirm('未检测到运行的 Motrix，是否启动？', () => {
        window.open('motrix://')
        hasConfirmed = true
        startPolling()
    }, () => {
        hasConfirmed = true
        cancelDownload()
    })

}

function checkMotrixRunningBeforeExecute(execFunc) {
    // 检查 Motrix 状态
    checkMotrixRunning((running) => {
        if (!running) {
            handleMotrixNotRunning(execFunc)
            return
        }
        execFunc && execFunc()
    })
}

function download_rpc(url, filename, rpc_dir, type = 'rpc') {
    if (type === 'rpc') {
        if (config.show_motrix_confirm === '0') {
            download_rpc_post({ url, filename, rpc_dir })
            return
        }
        // 检查 Motrix 状态
        checkMotrixRunningBeforeExecute(() => {
            download_rpc_post({ url, filename, rpc_dir })
        })
    } else if (type === 'ariang') {
        download_rpc_ariang({ url, filename, rpc_dir })
    } else {
        Message.error('未知下载方式: ' + type)
    }
}

let download_rpc_clicked = false

function download_rpc_post(video) {
    download_rpc_post_all([video])
}

function get_rpc_error_message(error) {
    const message = error && error.message ? String(error.message) : ''
    if (/unauthorized/i.test(message)) {
        return 'RPC 未授权，请检查 RPC 密钥'
    }
    return message || `错误码 ${error && error.code !== undefined ? error.code : '未知'}`
}

function download_rpc_post_all(videos) {
    if (download_rpc_clicked) {
        Message.miaow()
        return
    }
    download_rpc_clicked = true
    const data = [...videos]
    ajax(get_rpc_post(data)).then(res => {
        const results = Array.isArray(res) ? res : [res]
        const errors = results.filter(item => item && item.error)
        if (errors.length) {
            const messages = [...new Set(errors.map(item => get_rpc_error_message(item.error)))]
            const success_count = results.filter(item => item && !item.error && item.result !== undefined).length
            const failed_count = Math.max(data.length - success_count, errors.length)
            const summary = `RPC 下载请求：成功 ${success_count}/${data.length}，失败 ${failed_count}/${data.length}`
            if (success_count > 0) {
                Message.warning(summary)
            } else {
                Message.error(summary)
            }
            console.error(messages.join('；'))
            return
        }
        if (results.length !== data.length || results.some(item => !item || item.result === undefined)) {
            Message.warning('请检查RPC参数')
            return
        }
        Message.success('RPC请求成功')
    }).catch(() => {
        Message.error('请检查RPC服务配置')
    }).finally(() => download_rpc_clicked = false)
    Message.info('发送RPC下载请求')
}

/**
 * AriaNg
 */
function get_ariang_set_hash(rpc) {
    return rpc
        ? `#!/settings/rpc/set/${rpc.domain.replace('://', '/')}/${rpc.port}${rpc.path}/${window.btoa(rpc.token)}`
        : ''
}

function open_ariang(rpc) {
    const hash_tag = rpc ? get_ariang_set_hash(rpc) : ''
    const a = document.createElement('a')
    a.style.display = 'none'
    a.onclick = () => {
        window.bp_aria2_window = window.open(config.ariang_host)
        if (hash_tag) {
            setTimeout(() => { // for safari
                window.bp_aria2_window.location.href = config.ariang_host + hash_tag
            }, 500)
        }
    }
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    return window.bp_aria2_window
}

function download_rpc_ariang_send(video) {
    const bp_aria2_window = window.bp_aria2_window
    let time = 100
    if (!bp_aria2_window || bp_aria2_window.closed) {
        open_ariang()
        time = 3000
    }
    setTimeout(() => {
        const bp_aria2_window = window.bp_aria2_window
        const cmd = [
            `url=${encodeURIComponent(window.btoa(video.url))}`,
            `out=${encodeURIComponent(video.filename)}`,
            `header=User-Agent:${window.navigator.userAgent}`,
            `header=Referer:${window.location.origin}`
        ]
        // issues#94
        if (video.rpc_dir || config.ariang_dir) {
            cmd.push(`dir=${encodeURIComponent(video.rpc_dir || config.ariang_dir)}`)
        }
        const task_hash = '#!/new/task?' + cmd.join('&')
        if (bp_aria2_window && !bp_aria2_window.closed) {
            bp_aria2_window.location.href = config.ariang_host + task_hash
            Message.success('发送RPC请求')
        } else {
            Message.warning('AriaNg页面未打开')
        }

    }, time)
}

function download_rpc_ariang(...videos) { // video: { url, filename, rpc_dir }
    if (videos.length == 0) {
        return
    }

    if (videos.length == 1 && Array.isArray(videos[0])) {
        download_rpc_ariang(...videos[0])
        return
    }
    // videos展开数组，是局部变量
    download_rpc_ariang_send(videos.pop())
    setTimeout(() => {
        download_rpc_ariang(...videos)
    }, 100)
}

/**
 * blob
 */
let download_blob_clicked = false, need_show_progress = true

function show_progress({ total, loaded, percent }) {
    if (need_show_progress) {
        MessageBox.alert(`文件大小：${prettyBytes(total)}(${total}Byte)<br/>` +
            `已经下载：${prettyBytes(loaded)}(${loaded}Byte)<br/>` +
            `当前进度：${percent}%<br/>下载中请勿操作浏览器，刷新或离开页面会导致下载取消！<br/>再次点击下载按钮可查看下载进度。`, () => {
                need_show_progress = false
            })
    }
    if (total === loaded) {
        MessageBox.alert('下载完成，请等待浏览器保存！')
        download_blob_clicked = false
    }
}

function download_blob(url, filename) {
    if (download_blob_clicked) {
        Message.miaow()
        need_show_progress = true
        return
    }
    const xhr = new XMLHttpRequest()
    xhr.open('get', url)
    xhr.responseType = 'blob'
    xhr.onload = function () {
        if (this.status === 200 || this.status === 304) {
            if ('msSaveOrOpenBlob' in navigator) {
                navigator.msSaveOrOpenBlob(this.response, filename)
                return
            }
            const blob_url = URL.createObjectURL(this.response)
            downloadBlobURL(blob_url, filename)
        } else {
            Message.error(`下载失败，HTTP ${this.status}`)
        }
        download_blob_clicked = false
    }
    need_show_progress = true
    xhr.onprogress = function (evt) {
        if (evt.lengthComputable) {
            const loaded = evt.loaded
            const total = evt.total
            show_progress({
                total: total,
                loaded: loaded,
                percent: Math.floor(100 * loaded / total)
            })
        }
    }
    xhr.onerror = function () {
        Message.error('下载失败')
        download_blob_clicked = false
    }
    xhr.send()
    download_blob_clicked = true // locked
    Message.info('准备开始下载')
}

/**
 * blob_merge
 */
let download_blob_merge_clicked = false, need_show_merge_progress = true

function download_blob_merge(video_url, audio_url, filename) {

    if (download_blob_merge_clicked) {
        Message.miaow()
        need_show_merge_progress = true
        return
    }

    download_blob_merge_clicked = true
    need_show_merge_progress = true
    const controller = new AbortController()
    function show_merge_progress({ message, loaded, total, isFinished }) {
        if (need_show_merge_progress) {
            const content = `
                ${message}</br>
                ${loaded && total && `
                下载进度: ${Math.round(loaded / total * 100)}% </br>
                文件大小：${prettyBytes(total)} <br/>
                已经下载：${prettyBytes(loaded)}` || ''}
                请勿操作浏览器，刷新或离开页面会导致下载取消！
            `
            MessageBox.confirm(content, () => {
                need_show_merge_progress = false
            }, () => {
                controller.abort()
            })
        }
        if (isFinished) {
            MessageBox.alert('下载完成，请等待浏览器保存！')
            download_blob_merge_clicked = false
        }
    }

    Message.info('准备开始下载')
    ffmpeg.mergeVideoAndAudio(video_url, audio_url, {
        showProgress: show_merge_progress,
        controller
    }).then((mergedBlob) => {
        if (!mergedBlob || mergedBlob.size === 0) {
            Message.error('合并视频失败')
            return
        }
        show_merge_progress({
            isFinished: true
        })
        downloadBlob(mergedBlob, filename)
    }).catch((error) => {
        console.error(error)
        if (error.name === 'AbortError') {
            Message.warning('已取消下载')
            return
        }
        if (!controller.signal.aborted) {
            controller.abort()
        }
        Message.error('合并下载失败')
    }).finally(() => {
        download_blob_merge_clicked = false
    })

}

/**
 * api
 */
function download_api(url, filename) {
    const api = config.download_api
    const api_sec = config.download_api_secret
    if (!api) {
        Message.warning('请配置下载接口')
        return
    }
    const data = { filename, ts: Date.now(), url }
    ajax({
        url: api,
        type: 'POST',
        data: api_sec ? getSignData(data, api_sec) : data,
    }).then(res => {
        console.info('download_api res:', res)
    })
    Message.success('请求已发送')
}

/**
 * danmaku & subtitle
 */
function _download_danmaku_ass(cid, title, return_type = null, callback = null) { // todo: 暂时使用随机弹幕
    ajax({
        url: `https://api.bilibili.com/x/v1/dm/list.so?oid=${cid}`,
        dataType: 'text'
    }).then(result => {
        const result_dom = $(result.replace(/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g, ''))
        if (!result_dom || !result_dom.find('d')[0]) {
            if (return_type === 'callback' && callback) {
                callback()
                return
            }
            Message.warning('未发现弹幕')
            return
        } else {
            // 1.json
            const danmaku_data = result_dom.find('d').map((i, el) => {
                const item = $(el)
                const p = item.attr('p').split(',')
                let type = 0
                if (p[1] === '4') {
                    type = 2
                } else if (p[1] === '5') {
                    type = 1
                }
                return [{ time: parseFloat(p[0]), type: type, color: parseInt(p[3]), text: item.text() }]
            }).get().sort((a, b) => a.time - b.time)
            // 2.dialogue
            const dialogue = (danmaku, scroll_id, fix_id) => {
                const encode = text => text.replace(/\{/g, '｛').replace(/\}/g, '｝').replace(/\r|\n/g, '')
                const colorCommand = color => {
                    const [r, g, b] = [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff]
                    return `\\c&H${((b << 16) | (g << 8) | r).toString(16)}&`
                }
                //const borderColorCommand = color => `\\3c&H${color.toString(16)}&`
                const isWhite = color => color === 16777215
                const scrollCommand = (top, left_a, left_b) => `\\move(${left_a},${top},${left_b},${top})`
                const fixCommand = (top, left) => `\\pos(${left},${top})`
                const [scrollTime, fixTime] = [8, 4]
                const { text, time } = danmaku
                const commands = [
                    danmaku.type === 0 ? scrollCommand(50 * (1 + Math.floor(Math.random() * 15)), 1920 + 50 * danmaku.text.length / 2, 0 - 50 * danmaku.text.length / 2) : fixCommand(50 * (1 + fix_id % 15), 960),
                    isWhite(danmaku.color) ? '' : colorCommand(danmaku.color)
                    //isWhite(danmaku.color) ? '' : borderColorCommand(danmaku.color)
                ]
                const formatTime = seconds => {
                    const div = (i, j) => Math.floor(i / j)
                    const pad = n => (n < 10 ? '0' + n : '' + n)
                    const integer = Math.floor(seconds)
                    const hour = div(integer, 60 * 60)
                    const minute = div(integer, 60) % 60
                    const second = integer % 60
                    const minorSecond = Math.floor((seconds - integer) * 100) // 取小数部分2位
                    return `${hour}:${pad(minute)}:${pad(second)}.${minorSecond}`
                }
                const fields = [
                    0, // Layer,
                    formatTime(time), // Start
                    formatTime(time + (danmaku.type === 0 ? scrollTime : fixTime)), // End
                    'Medium', // Style
                    '', // Name
                    '0', // MarginL
                    '0', // MarginR
                    '0', // MarginV
                    '', // Effect
                    '{' + commands.join('') + '}' + encode(text) // Text
                ]
                return 'Dialogue: ' + fields.join(',')
            }
            // todo 3. make
            const content = [
                '[Script Info]',
                '; Script generated by injahow/user.js',
                '; https://github.com/injahow/user.js',
                `Title: ${title}`,
                'ScriptType: v4.00+',
                `PlayResX: ${1920}`,
                `PlayResY: ${1080}`,
                'Timer: 10.0000',
                'WrapStyle: 2',
                'ScaledBorderAndShadow: no',
                '',
                '[V4+ Styles]',
                'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
                'Style: Small,微软雅黑,36,&H66FFFFFF,&H66FFFFFF,&H66000000,&H66000000,0,0,0,0,100,100,0,0,1,1.2,0,5,0,0,0,0',
                'Style: Medium,微软雅黑,52,&H66FFFFFF,&H66FFFFFF,&H66000000,&H66000000,0,0,0,0,100,100,0,0,1,1.2,0,5,0,0,0,0',
                'Style: Large,微软雅黑,64,&H66FFFFFF,&H66FFFFFF,&H66000000,&H66000000,0,0,0,0,100,100,0,0,1,1.2,0,5,0,0,0,0',
                'Style: Larger,微软雅黑,72,&H66FFFFFF,&H66FFFFFF,&H66000000,&H66000000,0,0,0,0,100,100,0,0,1,1.2,0,5,0,0,0,0',
                'Style: ExtraLarge,微软雅黑,90,&H66FFFFFF,&H66FFFFFF,&H66000000,&H66000000,0,0,0,0,100,100,0,0,1,1.2,0,5,0,0,0,0',
                '',
                '[Events]',
                'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
            ]
            let scroll_id = 0, fix_id = 0
            for (const danmaku of danmaku_data) {
                if (danmaku.type === 0) {
                    scroll_id++
                } else {
                    fix_id++
                }
                content.push(dialogue(danmaku, scroll_id, fix_id))
            }
            // 4.ass & return
            const data = content.join('\n')
            if (return_type === null || return_type === 'file') {
                downloadBlob(new Blob([data], { type: 'text/ass' }), title + '.ass')
            } else if (return_type === 'callback' && callback) {
                callback(data)
            }
        }
    }).catch(() => {
        if (return_type === 'callback' && callback) {
            callback()
        }
    })
}

function download_danmaku_ass(cid, title) {
    _download_danmaku_ass(cid, title, 'file')
}

function download_subtitle_vtt(p = 0, filename) {
    const download_subtitle = blob_url => {
        if (!blob_url) {
            Message.warning('未发现字幕')
            return
        }
        downloadBlobURL(blob_url, filename + '.vtt')
    }
    api.get_subtitle_url(p, download_subtitle)
}

function download_blob_zip(blob_data, filename) {
    if (!blob_data) return
    downloadBlob(blob_data, filename + '.zip')
}

/**
 * 批量下载弹幕
 * @param {Array} videos
 * @param {JSZip} zip
 * @returns
 */
function download_danmaku_ass_zip(videos, zip) {
    if (!videos) return
    if (videos.length === 0) {
        if (Object.keys(zip.files).length === 0) {
            Message.warning('未发现弹幕')
            return
        }
        zip.generateAsync({ type: 'blob' }).then(data => download_blob_zip(data, video.base().getFilename() + '_ass'))
        return
    }
    const { cid, filename } = videos.pop()
    _download_danmaku_ass(cid, filename, 'callback', data => {
        if (data) {
            zip.file(filename + '.ass', data)
        }
        setTimeout(() => {
            download_danmaku_ass_zip(videos, zip)
        }, 1000)
    })
}

/**
 * 批量下载字幕
 * @param {Array} videos
 * @param {JSZip} zip
 * @returns
 */
function download_subtitle_vtt_zip(videos, zip) {
    if (!videos) return
    if (videos.length === 0) {
        if (Object.keys(zip.files).length === 0) {
            Message.warning('未发现字幕')
            return
        }
        zip.generateAsync({ type: 'blob' }).then(data => download_blob_zip(data, video.base().getFilename() + '_vtt'))
        return
    }
    const { p, filename } = videos.pop()
    api.get_subtitle_data(p, data => {
        if (data) {
            zip.file(filename + '.vtt', data)
        }
        setTimeout(() => {
            download_subtitle_vtt_zip(videos, zip)
        }, 1000)
    })
}

function format(urlStr) {
    let pathname = ''
    try {
        const url = new URL(urlStr)
        pathname = url.pathname
    } catch (e) {
        pathname = urlStr.split(/[?#]/)[0]
    }

    if (!pathname) return ''

    const lowerPath = pathname.toLowerCase()
    if (lowerPath.endsWith('.mp4') || lowerPath.endsWith('.m4s')) {
        return '.mp4'
    } else if (lowerPath.endsWith('.flv')) {
        return '.flv'
    }

    console.warn('意外的url文件：' + pathname)
    const dotIndex = pathname.lastIndexOf('.')
    if (dotIndex !== -1) {
        return pathname.substring(dotIndex)
    }

    return ''
}

function download(url, filename, type) {
    filename = filename.replace(/[\/\\*|]+/g, '-')
        .replace(/:/g, '：')
        .replace(/\?/g, '？')
        .replace(/"/g, '\'')
        .replace(/</g, '《')
        .replace(/>/g, '》')
    if (type === 'blob') {
        download_blob(url, filename)
    } else if (type === 'rpc' || type === 'ariang') {
        download_rpc(url, filename, null, type)
    } else if (type === 'api') {
        download_api(url, filename)
    }
}

export const Download = {
    url_format: format,
    download,
    download_blob_merge,
    download_all,
    download_danmaku_ass,
    download_subtitle_vtt,
    open_ariang,
    get_ariang_set_hash
}

