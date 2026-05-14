'use strict';

const express = require('express');
const router  = express.Router();
const { getPool, sql, SALES_PURCH_OR } = require('../config/db');
const authCheck = require('../middleware/authCheck');

router.use(authCheck);

const PAGE_SIZE = 30;

// GET /api/items/classes/dae — 대분류 목록
router.get('/classes/dae', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT DISTINCT SIC.Dae_Class_Code, SIC.Item_Class_Name AS Dae_Class_Name
      FROM dbo.ST_Item_Class SIC
      INNER JOIN dbo.ST_Item SI
        ON SI.Item_Div = SIC.Item_Div AND SI.Dae_Class_Code = SIC.Dae_Class_Code
      WHERE SIC.Class_Level = '1'
      ORDER BY SIC.Dae_Class_Code
    `);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error('대분류 목록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/items/classes/jung?daeCode= — 중분류 목록
router.get('/classes/jung', async (req, res) => {
  const { daeCode } = req.query;
  if (!daeCode) return res.json({ success: true, data: [] });
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('daeCode', sql.VarChar(10), daeCode)
      .query(`
        SELECT DISTINCT SIC.Jung_Class_Code, SIC.Item_Class_Name AS Jung_Class_Name
        FROM dbo.ST_Item_Class SIC
        INNER JOIN dbo.ST_Item SI
          ON  SI.Item_Div       = SIC.Item_Div
          AND SI.Dae_Class_Code  = SIC.Dae_Class_Code
          AND SI.Jung_Class_Code = SIC.Jung_Class_Code
        WHERE SIC.Class_Level    = '2'
          AND SIC.Dae_Class_Code = @daeCode
        ORDER BY SIC.Jung_Class_Code
      `);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error('중분류 목록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/items/classes/so?daeCode=&jungCode= — 소분류 목록
router.get('/classes/so', async (req, res) => {
  const { daeCode, jungCode } = req.query;
  if (!daeCode || !jungCode) return res.json({ success: true, data: [] });
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('daeCode',  sql.VarChar(10), daeCode)
      .input('jungCode', sql.VarChar(10), jungCode)
      .query(`
        SELECT DISTINCT SIC.So_Class_Code, SIC.Item_Class_Name AS So_Class_Name
        FROM dbo.ST_Item_Class SIC
        INNER JOIN dbo.ST_Item SI
          ON  SI.Item_Div       = SIC.Item_Div
          AND SI.Dae_Class_Code  = SIC.Dae_Class_Code
          AND SI.Jung_Class_Code = SIC.Jung_Class_Code
          AND SI.So_Class_Code   = SIC.So_Class_Code
        WHERE SIC.Class_Level     = '3'
          AND SIC.Dae_Class_Code  = @daeCode
          AND SIC.Jung_Class_Code = @jungCode
        ORDER BY SIC.So_Class_Code
      `);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    console.error('소분류 목록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/items?search=&daeCode=&jungCode=&soCode=&offset=0
router.get('/', async (req, res) => {
  const search   = req.query.search   || '';
  const daeCode  = req.query.daeCode  || '';
  const jungCode = req.query.jungCode || '';
  const soCode   = req.query.soCode   || '';
  const offset   = Math.max(0, parseInt(req.query.offset, 10) || 0);
  const empNo    = req.session.empNo;
  const isAdmin  = req.session.isAdmin;
  const today    = new Date().toISOString().slice(0, 10).replace(/-/g, '');

  try {
    const pool    = await getPool();
    const request = pool.request()
      .input('search',   sql.NVarChar(100), `%${search}%`)
      .input('today',    sql.Char(8),        today)
      .input('offset',   sql.Int,            offset)
      .input('pageSize', sql.Int,            PAGE_SIZE + 1);

    let classFilter = '';
    if (daeCode)  { request.input('daeCode',  sql.VarChar(10), daeCode);  classFilter += ' AND i2.Dae_Class_Code  = @daeCode'; }
    if (jungCode) { request.input('jungCode', sql.VarChar(10), jungCode); classFilter += ' AND i2.Jung_Class_Code = @jungCode'; }
    if (soCode)   { request.input('soCode',   sql.VarChar(10), soCode);   classFilter += ' AND i2.So_Class_Code   = @soCode'; }

    let query;
    if (isAdmin) {
      query = `
        SELECT TOP (@pageSize)
          i.Item_Code,
          i.Item_Name,
          i.Model,
          i.Base_Unit,
          0 AS Dgoods_Plan_Price
        FROM (
          SELECT Item_Code, Item_Name, Model, Base_Unit,
            ROW_NUMBER() OVER (ORDER BY Item_Code) AS rn
          FROM dbo.ST_Item i2
          WHERE (i2.End_Date IS NULL OR i2.End_Date = '' OR i2.End_Date >= @today)
            AND (i2.Item_Code LIKE @search OR i2.Item_Name LIKE @search OR i2.Model LIKE @search)
            ${classFilter}
        ) i
        WHERE i.rn > @offset
        ORDER BY i.rn
      `;
    } else {
      request
        .input('empNo',        sql.VarChar(15), empNo)
        .input('salesPurchOr', sql.Char(2),     SALES_PURCH_OR);
      query = `
        SELECT TOP (@pageSize)
          i.Item_Code,
          i.Item_Name,
          i.Model,
          i.Base_Unit,
          ISNULL(p.Intnal_Price, 0) AS Dgoods_Plan_Price
        FROM (
          SELECT
            i2.Item_Code, i2.Item_Name, i2.Model, i2.Base_Unit,
            ROW_NUMBER() OVER (ORDER BY i2.Item_Code) AS rn
          FROM dbo.ST_Item i2
          WHERE EXISTS (
            SELECT 1
            FROM dbo.ST_Deal_Com_By_Price_Histr h
            WHERE h.Deal_Com_Code  = @empNo
              AND h.Item_Code      = i2.Item_Code
              AND h.Curr_Code      = 'KRW'
              AND h.Sales_Purch_Or = @salesPurchOr
          )
          AND (i2.End_Date IS NULL OR i2.End_Date = '' OR i2.End_Date >= @today)
          AND (i2.Item_Code LIKE @search OR i2.Item_Name LIKE @search OR i2.Model LIKE @search)
          ${classFilter}
        ) i
        CROSS APPLY (
          SELECT TOP 1 ISNULL(Intnal_Price, 0) AS Intnal_Price
          FROM dbo.ST_Deal_Com_By_Price_Histr
          WHERE Deal_Com_Code    = @empNo
            AND Item_Code        = i.Item_Code
            AND Curr_Code        = 'KRW'
            AND Sales_Purch_Or   = @salesPurchOr
            AND Price_Apply_Date <= @today
          ORDER BY Price_Apply_Date DESC, Uniq_Seq_No DESC
        ) p
        WHERE i.rn > @offset
        ORDER BY i.rn
      `;
    }

    const result = await request.query(query);

    const rows    = result.recordset;
    const hasMore = rows.length > PAGE_SIZE;
    if (hasMore) rows.pop();

    res.json({ success: true, data: rows, hasMore, offset });
  } catch (err) {
    console.error('품목 목록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

module.exports = router;
