# src/api/generated · 自动生成的接口层

来源：`swagger.json`（2026-11-30，411 个操作 / 23 个 tag）。
生成方式：脚本按 tag 分文件，函数名为 `operationId` 的 camelCase 形式（`_` 与 `-` 都作分隔符）。

## 为什么单独放一个目录

项目里 `src/api/modules/` 已经有约 371 个手写函数（kb、doctor、caregiver 等），其中不少和 swagger 里的路径重复。
直接覆盖会冲掉这些文件里已有的业务包装（ID 字符串化、状态枚举、占位注释）。
所以这里生成一份**完整、纯净**的版本，放在 `generated/` 下独立存在，`index.js` 只导出本目录，不并入 `src/api/index.js`。

## 用法

```js
// 推荐：整包导入
import { getCaregiverConversations, postFilesUpload } from '@/api/generated'

// 或按模块导入
import { getCaregiverConversations } from '@/api/generated/caregiver.js'
```

项目没有 `@` 别名，路径改用相对形式：`../../api/generated`（页面）、`../../../api/generated`（components）。

## 函数签名约定

| 形态 | 签名 |
| --- | --- |
| 无参 GET | `fn()` |
| 带 query 的 GET | `fn(params = {})` |
| 带路径参数 | `fn(id)` 或 `fn(patientId, id)`，按路径顺序 |
| POST / PUT 带 body | `fn(data)` 或 `fn(id, data)` |
| DELETE | `fn(id)` |

- 路径参数在模板里已包 `encodeURIComponent(String(x))`
- query 参数统一 `params`，body 统一 `data`
- 雪花 ID 不做额外转换，由 `http` 封装层负责

## 需要手工注意的四处

1. `/files/upload`、`/files/uploads` 等 4 个接口是 `multipart/form-data`，`data` 必须传 `FormData`，不要传普通对象。
2. 21 个接口有两个路径参数（如 `/patients/{id}/attachments/{attachmentId}`），签名顺序严格按路径顺序。
3. 部分 GET 接口在 swagger 里没有声明 query 参数，但后端实际接受（如 `/caregiver/conversations/departments`），已按有参签名生成 `params = {}`。
4. 函数名沿用 HTTP 动词（`postXxx` / `putXxx`），如需 `createXxx` / `updateXxx` 的业务命名，在业务层再包一层，不要改本目录。

## 与现有 modules 的关系

- 已有 `modules/*.js` 的函数继续用，不要删
- 新页面优先从 `generated/` 取，避免再手写一遍
- 确认某模块可以整体替换时，再把 `generated/xxx.js` 的内容合并进 `modules/xxx.js`，一次一个模块

## 重新生成

```bash
python3 gen_api.py   # 脚本放在项目根 tools/ 下
```

`_函数索引.md` 是 411 个函数的检索表，按 tag 分组，可用来快速定位函数名。
