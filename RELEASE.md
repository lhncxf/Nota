# 发布说明模板

> 每次发版时复制本模板改写，随 dmg 一起发布到 GitHub Releases。

## Nota vX.Y.Z

一句话概述本版本重点。

### 新增

- …

### 改进

- …

### 修复

- …

---

## 安装指引（无开发者账号签名，必读）

应用未经 Apple 公证（未购买开发者账号），首次打开会被 macOS Gatekeeper 拦截，属正常现象：

1. 双击 dmg，将 **Nota** 拖入「应用程序」
2. 首次打开提示「无法验证开发者」时：打开 **系统设置 → 隐私与安全性**，滚动到底部，点 **仍要打开**，输入密码确认
3. 也可以用终端一步放行：

   ```bash
   xattr -cr /Applications/Nota.app
   ```

> 仅支持 Apple Silicon（M 系列芯片）Mac，需要 macOS 13+。

---

## 发版步骤（维护者）

1. 更新 `package.json` 的 `version`
2. `pnpm pack:dmg` 产出 `dist/Nota-X.Y.Z-arm64.dmg`
3. 打 tag：`git tag vX.Y.Z && git push origin vX.Y.Z`
4. `gh release create vX.Y.Z dist/Nota-X.Y.Z-arm64.dmg --title "Nota vX.Y.Z" --notes-file RELEASE.md`
5. 发布说明中记得回填本版本的实际变更内容
