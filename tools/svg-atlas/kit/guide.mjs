import { readFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pages = new Map([
  ['README.md', '#guide'],
  ['INTEGRATION.md', '#integration'],
  ['VALIDATION.md', '#validation'],
  ['data/README.md', '#measurements'],
]);
const localPath = file => relative(root, file).split(sep).join('/');

// 只有图谱请求说明文件时才加载 VitePress。保留仓库相对路径和图谱自己的锚点。
async function renderer() {
  const { createMarkdownRenderer } = await import('vitepress');
  const md = await createMarkdownRenderer(root, { html: false, anchor: { permalink: false } });
  md.renderer.rules.fence = (tokens, i) => '<pre><code>' + md.utils.escapeHtml(tokens[i].content) + '</code></pre>';
  md.renderer.rules.link_open = (tokens, i, options, env, self) => {
    const token = tokens[i];
    const href = token.attrGet('href');
    if (!/^(?:[a-z]+:|#|\/)/i.test(href)) {
      const path = localPath(resolve(dirname(env.path), href));
      token.attrSet('href', pages.get(path) || path.replace(/^index\.html(?=#|$)/, '') || '#gallery');
    }
    return self.renderToken(tokens, i, options);
  };
  return md;
}

export function atlasGuide() {
  let ready;
  return {
    name: 'svg-atlas-guide',
    async load(id) {
      if (!id.endsWith('?atlas-guide')) return null;
      const path = id.split('?')[0];
      const relativePath = localPath(path);
      if (!pages.has(relativePath)) return null;
      this.addWatchFile(path);
      ready ??= renderer();
      const html = (await ready).render(await readFile(path, 'utf8'), { path, relativePath });
      return 'export default ' + JSON.stringify(html) + ';';
    },
  };
}
