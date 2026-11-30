# SystemBase

前后端分离基础框架：**pnpm monorepo = NestJS + Prisma + MySQL（后端）｜ Vue3 + TS + Element Plus（前端）**，内置动态定时任务、按天滚动日志、RBAC 权限、操作审计等基础能力，业务模块可整体删除复用。

## 目录结构

```
systembase/
├── apps/
│   ├── server/        # NestJS 后端(core 框架层 + modules 系统模块(auth/user/role/menu/job/monitor/config/dict/file/notice) + example 示例)
│   └── web/           # Vue3 + TS 管理端(登录/布局/系统管理页面)
├── packages/
│   └── shared/        # 前后端共享：业务错误码 BizCode、响应结构、分页类型、密码规则、建树工具
├── deploy/
│   ├── envs/          # 环境配置：local.env + remote-<名字>.env；模板 remote.env.example / local.env.example 已提交
│   └── server/        # 服务器部署：初始化 / 发布 / 运维 / SSL 脚本，PM2 与 Nginx 模板
├── docs/              # 架构、模块开发、定时任务、部署文档
├── sb.sh / sb.ps1     # 统一入口：./sb.sh local start | remote-pre deploy | remote-release ...
├── start-local.sh / start-local.ps1   # 本地启动实现（由 sb 分发，也可直接执行）
├── deploy.sh / deploy.ps1             # 远程部署实现（由 sb 分发，也可直接执行）
├── Makefile           # 常用命令
└── pnpm-workspace.yaml
```

## 环境要求

| 依赖 | 版本 | 说明 |
|---|---|---|
| Node.js | ≥ 20.10 | |
| pnpm | 9.x | 已在根 `package.json` 用 `packageManager` 锁定，执行 `corepack enable` 后自动使用正确版本 |
| MySQL | 8.x | 本地开发直连（或用 `docker compose -f docker-compose.dev.yml up -d` 起一个）；服务器部署 `init` 可自动安装 |
| Redis | 可选 | 多实例部署时用（`LOCK_DRIVER=redis`）；单机不需要 |

## 5 分钟跑起来

```bash
corepack enable                                        # 自动使用锁定的 pnpm 9
cp deploy/envs/local.env.example deploy/envs/local.env # 确认 DATABASE_URL 指向本机 MySQL（库不存在会自动创建）
./sb.sh local start                                    # Windows: powershell -ExecutionPolicy Bypass -File sb.ps1 local start
```

一条命令完成：安装依赖 → 数据库迁移 → 种子数据（超管 admin/admin123）→ 后台启动前后端 → 等待就绪。
登录 `http://localhost:5173` ｜ admin / admin123。`./sb.sh local stop | status | fresh | logs` 见 [部署指南](docs/deploy.md)。

> 没装 MySQL：`docker compose -f docker-compose.dev.yml up -d`，把 `local.env` 的 `DATABASE_URL` 改成 `mysql://root:root@127.0.0.1:3306/system_base`。
> 只想单独调试一端：`pnpm dev:server` / `pnpm dev:web`（不建 `.env` 软链、不跑迁移，日常请用 `./sb.sh local start`，`make dev` 等价）。

## 基于本框架开新项目

```bash
./sb.sh init-project --name crm --title 客户管理系统 --remove-example          # 预览要改什么
./sb.sh init-project --name crm --title 客户管理系统 --remove-example --yes    # 执行：改项目名/包作用域 @crm/*/库名，删除示例模块
pnpm install && pnpm lint && pnpm test
./sb.sh gen-crud customer --title 客户管理                                     # 生成第一个业务模块（先 --dry-run 看看）
```

开发约定见 [CONTRIBUTING](CONTRIBUTING.md)；跟随框架上游升级见 [升级路径](docs/upgrade-path.md)。

## 质量保障

| 命令 | 内容 |
|---|---|
| `pnpm lint` | 全部包类型检查 + `prisma validate` + ESLint |
| `pnpm test` | 后端单测（jest，覆盖率门：语句 / 行 50%、分支 52%、函数 48%，见 `apps/server/package.json`）+ 前端单测（vitest） |
| `pnpm --filter @sb/server test:e2e` | 主链路 E2E（独立库 `system_base_e2e`） |
| `./sb.sh setup-hooks` | 启用 pre-commit：提交前自动跑 lint + test + 生成文档漂移检查 |

CI（`.github/workflows/ci.yml`）另外做：代码生成器冒烟、部署脚本检查（bash + shellcheck + PowerShell 语法）、生产依赖漏洞审计、Dependabot 每周依赖更新。

## 三环境发布（统一入口 sb.sh / sb.ps1）

全部环境配置集中在 `deploy/envs/`（example 已提交，实际文件已被 gitignore，含密码勿提交）：

| 环境 | 配置文件 | 内容 |
|---|---|---|
| `local` | `deploy/envs/local.env` | 后端端口 `PORT`、前端端口 `WEB_PORT`、本机 `DATABASE_URL` 等 |
| `remote-pre` | `deploy/envs/remote-pre.env` | SSH 地址/端口/用户/密码、部署目录、PM2 应用名 + 应用全套运行配置 |
| `remote-release` | `deploy/envs/remote-release.env` | 同上（指向正式服务器） |

所有远程环境共用一份模板 `deploy/envs/remote.env.example`，**新增环境复制同一份**即可（环境名只能小写字母、数字、连字符，脚本按文件名自动识别）：

```bash
cp deploy/envs/remote.env.example deploy/envs/remote-<名字>.env         # 填 SSH_HOST 与应用配置
# 例：cp deploy/envs/remote.env.example deploy/envs/remote-pre.env
ssh-copy-id root@服务器IP              # SSH 免密（推荐）；或在 env 里填 SSH_PASSWORD（Mac/Linux 需 sshpass）
./sb.sh remote-pre init                # 首次：初始化预发布服务器并发布
./sb.sh remote-pre deploy              # 日常发布预发布（失败自动回滚）
./sb.sh remote-release init            # 正式环境首次初始化
./sb.sh remote-release deploy          # 日常发布正式
```

`status` / `logs [ERROR]` / `rollback` / `ssl 域名` / `ssh` 等命令对两个远程环境通用（Windows 用 `sb.ps1`，命令一致），见 [部署指南](docs/deploy.md#方式二服务器一键部署pm2--nginx推荐)。同一台服务器部署多环境时，`DEPLOY_DIR` 与 `APP_NAME` 各环境要不同。

## 核心能力

| 能力 | 说明 |
|---|---|
| 认证 | JWT accessToken(2h) + refreshToken(7d) 轮换，前端静默续期 |
| RBAC | 用户-角色-菜单/权限点，接口级 `@RequirePermissions` + 前端 `v-permission` |
| 动态定时任务 | cron 存 DB、代码注册 handler，管理页增删改即时生效，支持分布式锁 |
| 日志 | **只落文件不落库**：每天一个 `app.YYYY-MM-DD.log`，`level` 区分 INFO/WARN/ERROR，`category` 区分 app/access/audit/job，traceId 全链路，敏感字段脱敏，按 `LOG_KEEP_DAYS` 自动清理 |
| 统一规范 | 统一响应 `{code,data,message,traceId}`、全局异常、DTO 强校验、分页基座、Prisma Migrate 迁移 |
| 安全 | helmet 安全头、请求体大小限制、登录限流、refreshToken 重放检测 |
| 性能 | 登录用户权限缓存（变更即时失效；`LOCK_DRIVER=redis` 时多实例通过 pub/sub 广播失效），访问日志跳过探活 |
| 可观测 | `/api/health`（综合）、`/api/health/live`（存活）、`/api/health/ready`（就绪：DB/Redis/日志目录）、`/api/metrics`（Prometheus 文本，开关控制）、日志告警任务 `system.logAlert` |
| 通用模块 | 系统参数（运行时可改、无需重启）、数据字典、文件管理（类型/大小白名单 + 鉴权下载）、通知公告（置顶/有效期/已读） |
| 安全 | 密码策略（长度/复杂度/弱密码字典/含用户名/过期）、强制改密、失败锁定、登录验证码（可选）、IP 白黑名单 |
| 效率工具 | Swagger API 文档（`/api/docs`）、CRUD 代码生成器（`./sb.sh gen-crud <模块>`）、数据库备份/恢复（`db-backup`/`db-restore`）、环境体检（`doctor`）、pre-commit 卡口 |
| 可选 Redis | `LOCK_DRIVER=redis|db`，未装 Redis 时自动降级数据库锁 |
| 审计 | 登录（含失败原因）、写操作（`@OperateLog`，成功/失败）、任务执行均写入日志文件；管理端「系统日志 / 登录日志 / 操作日志」按天检索、可下载原文件 |
| 前端 | 菜单→动态路由、路由级权限 + 403 页、按钮 `v-permission`；错误提示分级且带追踪码；路由加载进度条；发版后旧 chunk 自动刷新 |

## 文档

- [文档地图（docs/README.md，按场景导航）](docs/README.md)
- [架构说明](docs/architecture.md)
- [业务模块开发指南](docs/module-guide.md)
- [定时任务指南](docs/job-guide.md)
- [部署指南](docs/deploy.md)
- [本地与远程发布流程（脚本调用链）](docs/flow.md)
- [升级路径（框架文件与业务文件的边界、跟随上游更新的步骤）](docs/upgrade-path.md)
- [框架成熟度差距分析（含待办优先级）](docs/gap-analysis.md)
- [存储路径速查（本地/远程：日志、数据库、网站、服务器）](docs/paths.md)
- [约定](docs/conventions.md)
