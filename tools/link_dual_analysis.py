import io
p = r'D:\deepseek\review\upgrade\SKILL.md'
s = io.open(p, encoding='utf-8').read()
if '双端需求分析' not in s:
    anchor = '## 入口：先按角色分流'
    inject = '> 两端服务对象不同、内容不同的完整分析见 [`references/双端需求分析.md`](references/双端需求分析.md)（先文案后功能）。\n\n## 入口：先按角色分流'
    s = s.replace(anchor, inject, 1)
    io.open(p, 'w', encoding='utf-8').write(s)
    print('SKILL 已链入双端需求分析')
else:
    print('已存在')