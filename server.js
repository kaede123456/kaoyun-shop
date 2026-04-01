/**
 * 考研网盘云群H5销售系统 - Node.js后端 (sql.js版本)
 */
require('dotenv').config();
const express = require('express');
const initSqlJs = require('sql.js');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'kaoyun-secret-key-2024';
const DB_PATH = path.join(__dirname, 'data', 'shop.db');

// ============ 数据库 ============
let db;
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// ============ 中间件 ============
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, message: { code: 429, msg: '请求过于频繁' } });
app.use('/api/', limiter);

// ============ 文件上传 ============
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const upDir = path.join(__dirname, 'public', 'uploads');
    if (!fs.existsSync(upDir)) fs.mkdirSync(upDir, { recursive: true });
    cb(null, upDir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1E9)}${path.extname(file.originalname)}`)
});
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// ============ DB工具 ============
function dbRun(sql, params = []) {
  db.run(sql, params);
  saveDb();
}
function dbGet(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return null;
}
function dbAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function dbExec(sql) { db.run(sql); }
function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// ============ 认证 ============
function checkAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ code: 401, msg: '未授权' });
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) { return res.status(401).json({ code: 401, msg: '登录已过期' }); }
}
function checkRole(roles) {
  return (req, res, next) => {
    if (!roles.includes(req.admin.role)) return res.status(403).json({ code: 403, msg: '权限不足' });
    next();
  };
}

// ============ 工具 ============
const generateOrderNo = () => `K${new Date().getFullYear()}${String(new Date().getMonth()+1).padStart(2,'0')}${String(new Date().getDate()).padStart(2,'0')}${String(Math.floor(Math.random()*100000)).padStart(5,'0')}`;

// ============ 用户端API ============

// 商品列表
app.get('/api/products', (req, res) => {
  try {
    const products = dbAll(`SELECT id, title, subtitle, cover_color, tags, benefits, price, original_price, stock, status, sort_order, view_count FROM products WHERE status = 'active' ORDER BY sort_order ASC, created_at DESC`);
    const result = products.map(p => ({ ...p, tags: JSON.parse(p.tags || '[]'), benefits: JSON.parse(p.benefits || '[]') }));
    res.json({ code: 200, data: result });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

// 商品详情
app.get('/api/products/:id', (req, res) => {
  try {
    const product = dbGet(`SELECT * FROM products WHERE id = ? AND status = 'active'`, [req.params.id]);
    if (!product) return res.status(404).json({ code: 404, msg: '不存在' });
    dbRun(`UPDATE products SET view_count = view_count + 1 WHERE id = ?`, [req.params.id]);
    res.json({ code: 200, data: { ...product, tags: JSON.parse(product.tags || '[]'), benefits: JSON.parse(product.benefits || '[]') } });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

// 创建订单
app.post('/api/orders', (req, res) => {
  try {
    const { product_id, remark } = req.body;
    if (!product_id) return res.status(400).json({ code: 400, msg: '请选择商品' });
    const product = dbGet(`SELECT * FROM products WHERE id = ? AND status = 'active'`, [product_id]);
    if (!product) return res.status(404).json({ code: 404, msg: '商品不存在' });
    const orderNo = generateOrderNo();
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    dbRun(`INSERT INTO orders (order_no, product_id, user_ip, total_fee, remark, status) VALUES (?, ?, ?, ?, ?, 'pending')`, [orderNo, product_id, ip, product.price, remark || '']);
    const order = dbGet(`SELECT last_insert_rowid() as id`);
    res.json({ code: 200, msg: '订单创建成功', data: { order_id: order.id, order_no: orderNo, total_fee: product.price, product_title: product.title } });
  } catch (e) { res.status(500).json({ code: 500, msg: '创建订单失败' }); }
});

// 模拟支付
app.post('/api/orders/:orderNo/pay', (req, res) => {
  try {
    const order = dbGet(`SELECT * FROM orders WHERE order_no = ?`, [req.params.orderNo]);
    if (!order) return res.status(404).json({ code: 404, msg: '订单不存在' });
    if (order.status !== 'pending') return res.status(400).json({ code: 400, msg: '订单状态不可支付' });
    dbRun(`UPDATE orders SET status = 'paid', pay_time = datetime('now') WHERE order_no = ?`, [order.order_no]);
    const autoShip = dbGet(`SELECT * FROM auto_ship WHERE product_id = ? ORDER BY sort_order ASC LIMIT 1`, [order.product_id]);
    if (autoShip) {
      dbRun(`UPDATE orders SET status = 'shipped', ship_time = datetime('now'), ship_content = ? WHERE order_no = ?`, [autoShip.content, order.order_no]);
    } else {
      dbRun(`UPDATE orders SET status = 'shipped', ship_time = datetime('now'), ship_content = '感谢购买！请添加客服微信获取资源。' WHERE order_no = ?`, [order.order_no]);
    }
    const updated = dbGet(`SELECT * FROM orders WHERE order_no = ?`, [order.order_no]);
    res.json({ code: 200, msg: '支付成功', data: { order_no: order.order_no, status: updated.status, ship_content: updated.ship_content } });
  } catch (e) { res.status(500).json({ code: 500, msg: '支付失败' }); }
});

// 我的订单
app.get('/api/my/orders', (req, res) => {
  try {
    const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const orders = dbAll(`SELECT o.*, p.title as product_title, p.cover_color, p.subtitle FROM orders o LEFT JOIN products p ON o.product_id = p.id WHERE o.user_ip = ? ORDER BY o.created_at DESC`, [ip]);
    res.json({ code: 200, data: orders });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

// 店铺配置
app.get('/api/config', (req, res) => {
  try {
    const configs = dbAll(`SELECT key, value FROM configs`);
    const configMap = {};
    configs.forEach(c => { configMap[c.key] = c.value; });
    res.json({ code: 200, data: configMap });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取配置失败' }); }
});

// ============ 管理端 ============

// 登录
app.post('/api/admin/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ code: 400, msg: '请输入用户名和密码' });
    const admin = dbGet(`SELECT * FROM admins WHERE username = ?`, [username]);
    if (!admin) return res.status(401).json({ code: 401, msg: '用户名或密码错误' });
    if (!bcrypt.compareSync(password, admin.password)) return res.status(401).json({ code: 401, msg: '用户名或密码错误' });
    dbRun(`UPDATE admins SET last_login = datetime('now') WHERE id = ?`, [admin.id]);
    const token = jwt.sign({ id: admin.id, username: admin.username, role: admin.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ code: 200, msg: '登录成功', data: { token, username: admin.username, nickname: admin.nickname, role: admin.role, avatar: admin.avatar } });
  } catch (e) { res.status(500).json({ code: 500, msg: '登录失败' }); }
});

// 管理员信息
app.get('/api/admin/profile', checkAuth, (req, res) => {
  const admin = dbGet(`SELECT id, username, nickname, role, avatar, created_at FROM admins WHERE id = ?`, [req.admin.id]);
  res.json({ code: 200, data: admin });
});

// ============ 商品管理 ============
app.get('/api/admin/products', checkAuth, (req, res) => {
  try {
    const products = dbAll(`SELECT * FROM products ORDER BY sort_order ASC, created_at DESC`);
    res.json({ code: 200, data: products.map(p => ({ ...p, tags: JSON.parse(p.tags || '[]'), benefits: JSON.parse(p.benefits || '[]') })) });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

app.post('/api/admin/products', checkAuth, checkRole(['admin', 'operator']), (req, res) => {
  try {
    const { id, title, subtitle, cover_color, tags, benefits, price, original_price, stock, status, sort_order } = req.body;
    if (!title || !price) return res.status(400).json({ code: 400, msg: '请填写商品名称和价格' });
    const tagsStr = JSON.stringify(tags || []);
    const benefitsStr = JSON.stringify(benefits || []);
    if (id) {
      dbRun(`UPDATE products SET title=?, subtitle=?, cover_color=?, tags=?, benefits=?, price=?, original_price=?, stock=?, status=?, sort_order=?, updated_at=datetime('now') WHERE id=?`, [title, subtitle||'', cover_color||'#FF6B35', tagsStr, benefitsStr, price, original_price||null, stock||999, status||'active', sort_order||0, id]);
    } else {
      dbRun(`INSERT INTO products (title, subtitle, cover_color, tags, benefits, price, original_price, stock, status, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [title, subtitle||'', cover_color||'#FF6B35', tagsStr, benefitsStr, price, original_price||null, stock||999, status||'active', sort_order||0]);
    }
    res.json({ code: 200, msg: '保存成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '保存失败' }); }
});

app.delete('/api/admin/products/:id', checkAuth, checkRole(['admin']), (req, res) => {
  try { dbRun(`DELETE FROM products WHERE id = ?`, [req.params.id]); res.json({ code: 200, msg: '删除成功' }); }
  catch (e) { res.status(500).json({ code: 500, msg: '删除失败' }); }
});

// ============ 订单管理 ============
app.get('/api/admin/orders', checkAuth, (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    let sql = `SELECT o.*, p.title as product_title FROM orders o LEFT JOIN products p ON o.product_id = p.id`;
    const params = [];
    if (status && status !== 'all') { sql += ` WHERE o.status = ?`; params.push(status); }
    sql += ` ORDER BY o.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));
    const orders = dbAll(sql, params);
    const totalCount = dbGet(`SELECT COUNT(*) as count FROM orders` + (status && status !== 'all' ? ` WHERE status = ?` : ''), status && status !== 'all' ? [status] : []);
    res.json({ code: 200, data: { orders, total: totalCount.count, page: parseInt(page), limit: parseInt(limit) } });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

app.post('/api/admin/orders/:id/ship', checkAuth, checkRole(['admin', 'operator']), (req, res) => {
  try {
    const { status, ship_content } = req.body;
    dbRun(`UPDATE orders SET status = ?, ship_content = ?, updated_at = datetime('now') ${status === 'shipped' ? ", ship_time = datetime('now')" : ""} WHERE id = ?`, [status || 'shipped', ship_content || '', req.params.id]);
    res.json({ code: 200, msg: '更新成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '更新失败' }); }
});

// ============ 配置 ============
app.get('/api/admin/config', checkAuth, (req, res) => {
  try {
    const configs = dbAll(`SELECT key, value, updated_at FROM configs`);
    const configMap = {};
    configs.forEach(c => { configMap[c.key] = c.value; });
    res.json({ code: 200, data: configMap });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

app.post('/api/admin/config', checkAuth, checkRole(['admin', 'operator']), (req, res) => {
  try {
    Object.entries(req.body).forEach(([key, value]) => {
      dbRun(`INSERT OR REPLACE INTO configs (key, value, updated_at) VALUES (?, ?, datetime('now'))`, [key, value]);
    });
    res.json({ code: 200, msg: '保存成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '保存失败' }); }
});

// ============ 自动发货 ============
app.get('/api/admin/auto-ship', checkAuth, (req, res) => {
  try {
    const items = dbAll(`SELECT a.*, p.title as product_title FROM auto_ship a LEFT JOIN products p ON a.product_id = p.id ORDER BY a.sort_order ASC`);
    res.json({ code: 200, data: items.map(a => ({ ...a, images: JSON.parse(a.images || '[]') })) });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

app.post('/api/admin/auto-ship', checkAuth, checkRole(['admin', 'operator']), (req, res) => {
  try {
    const { product_id, content, images } = req.body;
    if (!content) return res.status(400).json({ code: 400, msg: '请填写发货内容' });
    const imagesStr = JSON.stringify(images || []);
    if (product_id) {
      const existing = dbGet(`SELECT id FROM auto_ship WHERE product_id = ?`, [product_id]);
      if (existing) dbRun(`UPDATE auto_ship SET content=?, images=? WHERE product_id=?`, [content, imagesStr, product_id]);
      else dbRun(`INSERT INTO auto_ship (product_id, content, images) VALUES (?, ?, ?)`, [product_id, content, imagesStr]);
    } else {
      dbRun(`INSERT INTO auto_ship (product_id, content, images) VALUES (?, ?, ?)`, [null, content, imagesStr]);
    }
    res.json({ code: 200, msg: '保存成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '保存失败' }); }
});

// ============ 子账号 ============
app.get('/api/admin/sub-accounts', checkAuth, checkRole(['admin']), (req, res) => {
  try {
    const accounts = dbAll(`SELECT id, username, nickname, role, avatar, created_at, last_login FROM admins`);
    res.json({ code: 200, data: accounts });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

app.post('/api/admin/sub-accounts', checkAuth, checkRole(['admin']), (req, res) => {
  try {
    const { username, password, nickname, role } = req.body;
    if (!username || !password) return res.status(400).json({ code: 400, msg: '请填写用户名和密码' });
    const hashedPassword = bcrypt.hashSync(password, 10);
    dbRun(`INSERT INTO admins (username, password, nickname, role) VALUES (?, ?, ?, ?)`, [username, hashedPassword, nickname || username, role || 'customer']);
    res.json({ code: 200, msg: '创建成功' });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(400).json({ code: 400, msg: '用户名已存在' });
    res.status(500).json({ code: 500, msg: '创建失败' });
  }
});

app.put('/api/admin/sub-accounts/:id', checkAuth, checkRole(['admin']), (req, res) => {
  try {
    const { nickname, role, password } = req.body;
    if (password) {
      const hashedPassword = bcrypt.hashSync(password, 10);
      dbRun(`UPDATE admins SET nickname = ?, role = ?, password = ? WHERE id = ?`, [nickname, role, hashedPassword, req.params.id]);
    } else {
      dbRun(`UPDATE admins SET nickname = ?, role = ? WHERE id = ?`, [nickname, role, req.params.id]);
    }
    res.json({ code: 200, msg: '更新成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '更新失败' }); }
});

app.delete('/api/admin/sub-accounts/:id', checkAuth, checkRole(['admin']), (req, res) => {
  try {
    if (parseInt(req.params.id) === req.admin.id) return res.status(400).json({ code: 400, msg: '不能删除自己' });
    dbRun(`DELETE FROM admins WHERE id = ?`, [req.params.id]);
    res.json({ code: 200, msg: '删除成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '删除失败' }); }
});

// ============ 上传 ============
app.post('/api/admin/upload', checkAuth, checkRole(['admin', 'operator']), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ code: 400, msg: '请选择文件' });
  res.json({ code: 200, msg: '上传成功', data: { url: `/uploads/${req.file.filename}` } });
});

// ============ 统计 ============
app.get('/api/admin/stats', checkAuth, (req, res) => {
  try {
    const totalOrders = dbGet(`SELECT COUNT(*) as count FROM orders`)?.count || 0;
    const totalRevenue = dbGet(`SELECT SUM(total_fee) as sum FROM orders WHERE status IN ('paid', 'shipped', 'completed')`)?.sum || 0;
    const todayOrders = dbGet(`SELECT COUNT(*) as count FROM orders WHERE date(created_at) = date('now')`)?.count || 0;
    const todayRevenue = dbGet(`SELECT SUM(total_fee) as sum FROM orders WHERE status IN ('paid', 'shipped', 'completed') AND date(created_at) = date('now')`)?.sum || 0;
    const products = dbGet(`SELECT COUNT(*) as count FROM products WHERE status = 'active'`)?.count || 0;
    const pendingOrders = dbGet(`SELECT COUNT(*) as count FROM orders WHERE status = 'pending'`)?.count || 0;
    const weekOrders = dbAll(`SELECT date(created_at) as date, COUNT(*) as count, SUM(total_fee) as revenue FROM orders WHERE created_at >= datetime('now', '-7 days') GROUP BY date(created_at) ORDER BY date ASC`);
    res.json({ code: 200, data: { totalOrders, totalRevenue: Math.round(totalRevenue * 100) / 100, todayOrders, todayRevenue: Math.round(todayRevenue * 100) / 100, products, pendingOrders, weekOrders } });
  } catch (e) { res.status(500).json({ code: 500, msg: '获取失败' }); }
});

// ============ 改密码 ============
app.post('/api/admin/change-password', checkAuth, (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const admin = dbGet(`SELECT password FROM admins WHERE id = ?`, [req.admin.id]);
    if (!bcrypt.compareSync(oldPassword, admin.password)) return res.status(400).json({ code: 400, msg: '原密码错误' });
    dbRun(`UPDATE admins SET password = ? WHERE id = ?`, [bcrypt.hashSync(newPassword, 10), req.admin.id]);
    res.json({ code: 200, msg: '密码修改成功' });
  } catch (e) { res.status(500).json({ code: 500, msg: '修改失败' }); }
});

// ============ SPA ============
app.get('*', (req, res) => {
  const idxPath = path.join(__dirname, 'public', 'index.html');
  if (fs.existsSync(idxPath)) res.sendFile(idxPath);
  else {
    res.send(`<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>考研网盘云群</title><style>body{font-family:-apple-system,sans-serif;background:#FF6B35;color:white;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center}h1{font-size:2em}p{opacity:.9}</style></head><body><div><h1>📚 考研网盘云群</h1><p>请先运行 npm run setup 初始化</p></div></body></html>`);
  }
});

// ============ 启动 ============
async function start() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
    // 如果数据库为空，先初始化
    if (fs.existsSync('./setup.js')) {
      console.log('数据库不存在，正在初始化...');
      const { execSync } = require('child_process');
      execSync('node setup.js', { stdio: 'inherit', cwd: __dirname });
      const newBuf = fs.readFileSync(DB_PATH);
      db = new SQL.Database(newBuf);
    }
  }

  app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════════╗
║     📚 考研网盘云群 H5销售系统                     ║
╠═══════════════════════════════════════════════════╣
║  🚀 服务器已启动                                   ║
║  📱 前台地址: http://localhost:${PORT}               ║
║  ⚙️  后台地址: http://localhost:${PORT}/admin        ║
╠═══════════════════════════════════════════════════╣
║  📋 管理员账号: admin / admin123                  ║
║  ⚠️  首次使用请立即修改密码！                       ║
╚═══════════════════════════════════════════════════╝
    `);
  });
}

start().catch(console.error);
