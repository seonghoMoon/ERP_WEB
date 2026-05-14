'use strict';

const sql = require('mssql');

// ※ 실제 서버 정보로 교체 필요
const dbConfig = {
  server: 'bizerp.ktns.kr',
  database: 'bizerp_서울산전',
  user: 'SEO',
  password: 'SEO197$',
  port: 2433,
  options: {
    encrypt: false,               // 사내 서버는 보통 false
    trustServerCertificate: true,
    enableArithAbort: true
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

const BUSNS_PLACE_CODE = 'ZZ';
const SALES_PURCH_OR = '10';

let pool = null;

async function getPool() {
  if (pool) return pool;
  pool = await sql.connect(dbConfig);
  console.log('MSSQL 연결 성공');
  return pool;
}

module.exports = { getPool, sql, BUSNS_PLACE_CODE, SALES_PURCH_OR };
