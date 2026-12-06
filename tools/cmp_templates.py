import io
import re

files = {
    'CDN(正解)': 'assets/成品CDN模板.html',
    '内联(现)': 'assets/一体化模板.html',
}
feats = {
    '9-tab': r'data-pane=',
    '浅读深读': r'浅读|深读',
    '知识库引用': r'知识库引用|cites',
    '淘宝链接': r'taobao',
    '代码下载': r'data-act="dl"',
    '创新点速览': r'创新点|亮点速览',
    '术语词典': r'词典',
    '状态机图': r'状态机',
    '看板条形': r'hbar',
    'PRODUCT_DATA': r'PRODUCT_DATA',
    '数据岛': r'codefiles-data',
    '接线可点': r'wire|wiring',
}

data = {}
for label, path in files.items():
    s = io.open(path, encoding='utf-8').read()
    data[label] = {k: len(re.findall(v, s)) for k, v in feats.items()}

print('%-12s %10s %10s' % ('功能', 'CDN正解', '内联现'))
print('-' * 36)
for k in feats:
    a = data['CDN(正解)'][k]
    b = data['内联(现)'][k]
    flag = '' if b >= a and a > 0 else ('  <-- 缺' if a > 0 and b == 0 else '')
    print('%-12s %10d %10d%s' % (k, a, b, flag))