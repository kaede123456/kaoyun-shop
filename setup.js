/**
 * 数据库初始化脚本
 * 运行: node setup.js
 */
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, 'data', 'shop.db');
const dataDir = path.dirname(dbPath);

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

async function init() {
  const SQL = await initSqlJs();

  let db;
  if (fs.existsSync(dbPath)) {
    const buf = fs.readFileSync(dbPath);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  // 创建表
  db.run(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      nickname TEXT DEFAULT '管理员',
      role TEXT DEFAULT 'admin' CHECK(role IN ('admin', 'operator', 'customer')),
      avatar TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT,
      cover_color TEXT DEFAULT '#FF6B35',
      tags TEXT DEFAULT '[]',
      benefits TEXT DEFAULT '[]',
      price REAL NOT NULL DEFAULT 0,
      original_price REAL,
      stock INTEGER DEFAULT 999,
      status TEXT DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'soldout')),
      sort_order INTEGER DEFAULT 0,
      view_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      product_id INTEGER NOT NULL,
      user_ip TEXT,
      user_agent TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'shipped', 'completed', 'refunded')),
      total_fee REAL NOT NULL,
      pay_time DATETIME,
      ship_time DATETIME,
      ship_content TEXT,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS configs (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT DEFAULT 'system',
      title TEXT,
      content TEXT,
      read_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS auto_ship (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER,
      content TEXT,
      images TEXT DEFAULT '[]',
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id)
    )
  `);

  console.log('📦 开始初始化数据库...');

  // 管理员
  const adminCount = db.exec("SELECT COUNT(*) FROM admins")[0];
  if (!adminCount || adminCount.values[0][0] === 0) {
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    db.run(`INSERT INTO admins (username, password, nickname, role) VALUES (?, ?, ?, ?)`, ['admin', hashedPassword, '超级管理员', 'admin']);
    console.log('✓ 已创建管理员账号: admin / admin123');
  }

  // 配置
  const configCount = db.exec("SELECT COUNT(*) FROM configs")[0];
  if (!configCount || configCount.values[0][0] === 0) {
    const configs = [
      ['shop_name', '考研网盘云群'],
      ['contact_wechat', 'kaoyun888'],
      ['notice', '🎓 专注考研资源，助你一战成硕！'],
      ['auto_reply', '感谢购买！人工客服将在24小时内联系您。'],
    ];
    configs.forEach(([k, v]) => db.run(`INSERT OR REPLACE INTO configs (key, value) VALUES (?, ?)`, [k, v]));
    console.log('✓ 已初始化店铺配置');
  }

  // 商品
  const productCount = db.exec("SELECT COUNT(*) FROM products")[0];
  if (!productCount || productCount.values[0][0] === 0) {
    const products = [
      ['27考研网盘云群', '全程更新·高效备考', '#FF6B35', JSON.stringify(['不加密', '含押题', '精华笔记']), JSON.stringify(['📚 27公共课全年（赠部分统考专业课）', '🎯 持续更新至初试结束', '💰 独家押题资料赠送', '🔓 百度网盘群/阿里云盘']), 19.90, 99.00, 1],
      ['考研全程旗舰班', '政英数全程·无死角覆盖', '#FF8C42', JSON.stringify(['高清无水印', '配套讲义', '答疑服务']), JSON.stringify(['📖 政英数全套课程+讲义', '👨‍🏫 名师团队授课', '📝 配套PDF讲义笔记', '💬 专属答疑群服务']), 39.90, 199.00, 2],
      ['专业课定向班', '目标院校·精准复习', '#E85D04', JSON.stringify(['定向院校', '直系学长', '真题资料']), JSON.stringify(['🎓 目标院校直系学长学姐', '📋 真题+答案详解', '📊 历年报录比分析', '🔥 复试指导']), 59.90, 299.00, 3],
      ['考研资料大礼包', '全部打包·一站式服务', '#DC2F02', JSON.stringify(['超值优惠', '全网最全', '持续更新']), JSON.stringify(['📦 考研全程所有资料', '🌟 赠送四六级/教资资料', '⏰ 每日更新不过期', '🎁 额外赠送学长笔记']), 29.90, 159.00, 4],
    ];
    products.forEach(p => {
      db.run(`INSERT INTO products (title, subtitle, cover_color, tags, benefits, price, original_price, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, p);
    });
    console.log(`✓ 已创建 ${products.length} 个示例商品`);
  }

  // 自动发货
  const autoShipCount = db.exec("SELECT COUNT(*) FROM auto_ship")[0];
  if (!autoShipCount || autoShipCount.values[0][0] === 0) {
    db.run(`INSERT INTO auto_ship (product_id, content, images) VALUES (?, ?, ?)`, [1, '🎉 恭喜您购买成功！\n\n📁 入群方式：\n1. 百度网盘搜索：考研资料库\n2. 添加群号：8888888\n3. 备注【考研】快速审核\n\n📱 如遇问题，请联系客服微信：kaoyun888', '[]']);
    console.log('✓ 已初始化自动发货内容');
  }

  // 保存
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);

  console.log('\n✅ 数据库初始化完成！');
  console.log('\n📋 管理员账号信息：');
  console.log('   用户名: admin');
  console.log('   密码: admin123');
  console.log('\n🔗 访问地址：');
  console.log('   前台: http://localhost:3000');
  console.log('   后台: http://localhost:3000/admin');
  console.log('\n💡 提示：首次使用请立即修改管理员密码！');

  db.close();
}

init().catch(console.error);
