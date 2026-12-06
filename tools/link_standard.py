import io
p = r'D:\deepseek\review\upgrade\SKILL.md'
s = io.open(p, encoding='utf-8').read()
if '成品达标标准' not in s:
    anchor = '## 参考资料清单'
    inject = '> 成品该长成什么样、门禁怎么验，见 [`references/成品达标标准.md`](references/成品达标标准.md)（代码下载/淘宝链接/9 tab/知识库引用统计/双端分端/三模式，硬性达标）。\n\n## 参考资料清单'
    s = s.replace(anchor, inject, 1)
    io.open(p, 'w', encoding='utf-8').write(s)
    print('SKILL 已链入成品达标标准')
else:
    print('已存在')