
/**
 * 清洗文件名：替换非法/控制字符，并按 UTF-8 字节数截断。
 * @param {*} value 原始文件名
 * @returns {string} 处理后的文件名
 */
function sanitizeFilename(value) {
    let name = String(value ?? '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').trim()
    // 为扩展名和字幕语言后缀预留空间（UTF-8 文件系统同样适用）。
    let bytes = 0
    const encoder = new TextEncoder()
    name = Array.from(name).filter(char => {
        bytes += encoder.encode(char).length
        return bytes <= 180
    }).join('').replace(/[. ]+$/g, '')
    // Windows 保留名不能直接作为文件名，加前缀规避。
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = '_' + name
    return name
}

/**
 * 根据文件名模板生成下载文件名。
 * @param {object} vb 视频信息对象
 * @param {string} template 文件名模板
 * @param {number} [p] 分P序号
 * @returns {string} 生成的文件名
 */
function downloadFilename(vb, template, p) {
    const fallback = vb.filename(p)
    if (typeof template !== 'string' || !template.trim()) return fallback
    const fields = {
        default: () => fallback,
        title: () => vb.getName(),
        part: () => vb.title(p),
        p: () => vb.p(p),
        total: () => vb.total(),
        bvid: () => vb.bvid(p),
        aid: () => vb.aid(p),
        cid: () => vb.cid(p),
        epid: () => vb.epid(p)
    }
    const rendered = template.replace(/\{([a-z]+)(?::(0?[1-9]))?\}/g, (token, key, width) => {
        if (!Object.prototype.hasOwnProperty.call(fields, key)) return token
        if (width && !['p', 'total', 'aid', 'cid', 'epid'].includes(key)) return token
        const value = String(fields[key]() ?? '')
        return width && value ? value.padStart(Number(width), '0') : value
    })
    return sanitizeFilename(rendered) || sanitizeFilename(fallback) || 'video'
}

export {
    downloadFilename,
    sanitizeFilename
}
