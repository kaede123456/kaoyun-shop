# 考研网盘云群 H5销售系统

一个面向考研学子的小型电商系统，支持商品展示、微信支付模拟、自动发货、管理后台等功能。

## 功能特性

### 🛒 用户端（H5页面）
- **店铺首页**：双列商品卡片布局，支持封面颜色自定义
- **商品详情**：底部弹窗展示商品完整信息、权益列表
- **下单购买**：一键下单，模拟微信支付
- **自动发货**：支付成功后自动展示发货内容（网盘链接、群号等）
- **个人中心**：查看订单历史、订单状态

### ⚙️ 管理后台
- **数据面板**：订单统计、收入统计、近7天趋势图
- **商品管理**：增删改查，支持封面颜色、标签、权益说明
- **订单管理**：查看订单、手动发货
- **自动发货**：配置每件商品的自动发货内容
- **店铺设置**：店铺名称、公告、客服微信等
- **子账号管理**：分配客服/运营/管理员权限

## 快速开始

### 本地运行

```bash
# 1. 进入项目目录
cd kaoyun-shop

# 2. 安装依赖
npm install

# 3. 初始化数据库（首次运行）
npm run setup

# 4. 启动服务器
npm start

# 5. 打开浏览器访问
# 前台：http://localhost:3000
# 后台：http://localhost:3000/admin
```

### 管理员账号
- 用户名：`admin`
- 密码：`admin123`

> ⚠️ 首次登录后请立即修改密码！

## 部署到服务器

### 环境要求
- Node.js >= 18.0.0
- npm

### 方式一：直接部署

```bash
npm install
npm run setup
PORT=3000 JWT_SECRET=your-secret-key npm start
```

### 方式二：使用 PM2

```bash
npm install -g pm2
pm2 start server.js --name kaoyun-shop
pm2 save
pm2 startup
```

### 方式三：Docker 部署

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run setup
EXPOSE 3000
CMD ["npm", "start"]
```

### 方式四：Render.com 免费部署

1. Fork 本项目到 GitHub
2. 在 [Render](https://render.com) 创建 Web Service
3. 连接到 GitHub 仓库
4. 设置构建命令：`npm install`
5. 设置启动命令：`node server.js`
6. 设置环境变量：`JWT_SECRET`（随机密钥）
7. 点击 Deploy

## 项目结构

```
kaoyun-shop/
├── server.js          # Node.js 后端服务
├── setup.js           # 数据库初始化脚本
├── package.json       # 项目依赖
├── data/              # SQLite 数据库文件（自动生成）
├── public/
│   ├── index.html     # 用户端 H5 页面
│   ├── admin.html     # 管理后台
│   └── admin.js       # 管理后台 JS
└── README.md
```

## API 接口

### 用户端
| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/products` | GET | 获取商品列表 |
| `/api/products/:id` | GET | 获取商品详情 |
| `/api/orders` | POST | 创建订单 |
| `/api/orders/:no/pay` | POST | 模拟支付 |
| `/api/my/orders` | GET | 我的订单 |
| `/api/config` | GET | 店铺配置 |

### 管理端
| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/admin/login` | POST | 管理员登录 |
| `/api/admin/products` | GET/POST | 商品管理 |
| `/api/admin/orders` | GET | 订单列表 |
| `/api/admin/auto-ship` | GET/POST | 自动发货配置 |
| `/api/admin/config` | GET/POST | 店铺配置 |
| `/api/admin/sub-accounts` | GET/POST | 子账号管理 |
| `/api/admin/stats` | GET | 数据统计 |

## 微信支付配置

当前版本为**模拟支付**，适合测试演示。如需接入真实微信支付：

1. 申请微信商户号
2. 使用 `wechat-pay` 或官方 SDK 替换 `/api/orders/:no/pay` 接口
3. 配置商户密钥和证书

## 注意事项

- 数据库文件存储在 `data/shop.db`
- 生产环境请修改 `JWT_SECRET` 环境变量
- 定期备份 `data` 目录
- 子账号权限说明：
  - **管理员**：全部权限
  - **运营**：商品管理、订单管理、自动发货、店铺设置
  - **客服**：仅查看订单

## 许可证

MIT License
