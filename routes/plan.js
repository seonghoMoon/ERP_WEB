'use strict';

const express = require('express');
const router = express.Router();
const { getPool, sql, BUSNS_PLACE_CODE } = require('../config/db');
const authCheck = require('../middleware/authCheck');

router.use(authCheck);

const PAGE_SIZE = 50;
const WEB_STATUS = { PENDING: '0', APPROVED: '1', REJECTED: '2', MODIFIED: '3' };

async function checkPlanStatus(pool, { empNo, planDate, planSeq, rowSeq }) {
  const r = await pool.request()
    .input('empNo',          sql.VarChar(15),  empNo)
    .input('planDate',       sql.Char(8),       planDate)
    .input('planSeq',        sql.VarChar(5),    planSeq)
    .input('rowSeq',         sql.Numeric(5, 0), rowSeq)
    .input('busnsPlaceCode', sql.VarChar(2),    BUSNS_PLACE_CODE)
    .query(`
      SELECT ISNULL(Web_Status, '0') AS Web_Status
      FROM dbo.BN_Dgoods_Plan
      WHERE Deal_Com_Code = @empNo
        AND Busns_Place_Code = @busnsPlaceCode
        AND Dgoods_Plan_No_Date = @planDate
        AND Dgoods_Plan_No_Seq = @planSeq
        AND Dgoods_Plan_Row_Seq = @rowSeq
    `);
  return r.recordset[0] ?? null;
}

// GET /api/plans?fromDate=yyyyMMdd&toDate=yyyyMMdd&offset=0
router.get('/', async (req, res) => {
  const empNo   = req.session.empNo;
  const isAdmin = req.session.isAdmin;
  const fromDate = req.query.fromDate || '';
  const toDate   = req.query.toDate   || '';
  const offset   = Math.max(0, parseInt(req.query.offset, 10) || 0);

  try {
    const pool    = await getPool();
    const request = pool.request()
      .input('busnsPlaceCode', sql.VarChar(2), BUSNS_PLACE_CODE)
      .input('offset',         sql.Int,         offset)
      .input('pageSize',       sql.Int,         PAGE_SIZE + 1);

    const vendorFilter = isAdmin ? '' : 'AND p.Deal_Com_Code = @empNo';
    if (!isAdmin) request.input('empNo', sql.VarChar(15), empNo);

    let dateFilter = '';
    if (fromDate && toDate) {
      request.input('fromDate', sql.Char(8), fromDate);
      request.input('toDate',   sql.Char(8), toDate);
      dateFilter = 'AND p.Dgoods_Plan_No_Date BETWEEN @fromDate AND @toDate';
    }

    const queryStr = `
      SELECT TOP (${PAGE_SIZE + 1})
        x.Busns_Place_Code,
        x.Dgoods_Plan_No_Date,
        x.Dgoods_Plan_No_Seq,
        x.Dgoods_Plan_Row_Seq,
        x.Deal_Com_Code,
        x.Item_Code,
        x.Item_Name,
        x.Model,
        x.Base_Unit,
        x.Dgoods_Plan_Qty,
        x.Dgoods_Qty,
        x.Dgoods_Plan_Price,
        x.Dgoods_Plan_Amt,
        x.Delivr_Date,
        x.GL_Rmk,
        x.Peculiar_Subject,
        x.Ins_Date_Time,
        x.Upd_Date_Time,
        x.Web_Status
      FROM (
        SELECT
          p.Busns_Place_Code,
          p.Dgoods_Plan_No_Date,
          p.Dgoods_Plan_No_Seq,
          p.Dgoods_Plan_Row_Seq,
          p.Deal_Com_Code,
          p.Item_Code,
          i.Item_Name,
          i.Model,
          i.Base_Unit,
          p.Dgoods_Plan_Qty,
          dg.Dgoods_Qty,
          p.Dgoods_Plan_Price,
          p.Dgoods_Plan_Amt,
          p.Delivr_Date,
          p.GL_Rmk,
          p.Peculiar_Subject,
          p.Ins_Date_Time,
          p.Upd_Date_Time,
          ISNULL(p.Web_Status, '0') AS Web_Status,
          ROW_NUMBER() OVER (
            ORDER BY p.Dgoods_Plan_No_Date DESC, p.Dgoods_Plan_No_Seq DESC, p.Dgoods_Plan_Row_Seq ASC
          ) AS rn
        FROM dbo.BN_Dgoods_Plan p
        LEFT JOIN dbo.ST_Item i ON i.Item_Code = p.Item_Code
        OUTER APPLY (
          SELECT ISNULL(SUM(g.Dgoods_Qty), 0) AS Dgoods_Qty
          FROM dbo.BN_Goods_Dgoods g
          WHERE g.Dgoods_Plan_Busns_Place_Code = p.Busns_Place_Code
            AND g.Dgoods_Plan_No_Date          = p.Dgoods_Plan_No_Date
            AND g.Dgoods_Plan_No_Seq           = p.Dgoods_Plan_No_Seq
            AND g.Dgoods_Plan_Row_Seq          = p.Dgoods_Plan_Row_Seq
        ) dg
        WHERE p.Busns_Place_Code = '${BUSNS_PLACE_CODE}'
          ${vendorFilter.replace('@empNo', `'${empNo}'`)}
          ${dateFilter.replace('@fromDate', `'${fromDate}'`).replace('@toDate', `'${toDate}'`)}
      ) x
      WHERE x.rn > ${offset}
      ORDER BY x.rn
    `;
    console.log('[납품계획 조회 쿼리]', queryStr);

    const result = await request.query(`
      SELECT TOP (@pageSize)
        x.Busns_Place_Code,
        x.Dgoods_Plan_No_Date,
        x.Dgoods_Plan_No_Seq,
        x.Dgoods_Plan_Row_Seq,
        x.Deal_Com_Code,
        x.Item_Code,
        x.Item_Name,
        x.Model,
        x.Base_Unit,
        x.Dgoods_Plan_Qty,
        x.Dgoods_Qty,
        x.Dgoods_Plan_Price,
        x.Dgoods_Plan_Amt,
        x.Delivr_Date,
        x.GL_Rmk,
        x.Peculiar_Subject,
        x.Ins_Date_Time,
        x.Upd_Date_Time,
        x.Web_Status
      FROM (
        SELECT
          p.Busns_Place_Code,
          p.Dgoods_Plan_No_Date,
          p.Dgoods_Plan_No_Seq,
          p.Dgoods_Plan_Row_Seq,
          p.Deal_Com_Code,
          p.Item_Code,
          i.Item_Name,
          i.Model,
          i.Base_Unit,
          p.Dgoods_Plan_Qty,
          dg.Dgoods_Qty,
          p.Dgoods_Plan_Price,
          p.Dgoods_Plan_Amt,
          p.Delivr_Date,
          p.GL_Rmk,
          p.Peculiar_Subject,
          p.Ins_Date_Time,
          p.Upd_Date_Time,
          ISNULL(p.Web_Status, '0') AS Web_Status,
          ROW_NUMBER() OVER (
            ORDER BY p.Dgoods_Plan_No_Date DESC, p.Dgoods_Plan_No_Seq DESC, p.Dgoods_Plan_Row_Seq ASC
          ) AS rn
        FROM dbo.BN_Dgoods_Plan p
        LEFT JOIN dbo.ST_Item i ON i.Item_Code = p.Item_Code
        OUTER APPLY (
          SELECT ISNULL(SUM(g.Dgoods_Qty), 0) AS Dgoods_Qty
          FROM dbo.BN_Goods_Dgoods g
          WHERE g.Dgoods_Plan_Busns_Place_Code = p.Busns_Place_Code
            AND g.Dgoods_Plan_No_Date          = p.Dgoods_Plan_No_Date
            AND g.Dgoods_Plan_No_Seq           = p.Dgoods_Plan_No_Seq
            AND g.Dgoods_Plan_Row_Seq          = p.Dgoods_Plan_Row_Seq
        ) dg
        WHERE p.Busns_Place_Code = @busnsPlaceCode
          ${vendorFilter}
          ${dateFilter}
      ) x
      WHERE x.rn > @offset
      ORDER BY x.rn
    `);

    const rows    = result.recordset;
    const hasMore = rows.length > PAGE_SIZE;
    if (hasMore) rows.pop();

    if (rows.length > 0) console.log('[납품계획 첫 레코드]', rows[0]);

    res.json({ success: true, data: rows, hasMore, offset });
  } catch (err) {
    console.error('납품계획 목록 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/plans — 발주 저장
router.post('/', async (req, res) => {
  const empNo = req.session.empNo;
  const { rows } = req.body;

  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ success: false, message: '발주 데이터가 없습니다.' });
  }

  const groups = [];
  const groupMap = {};
  for (const row of rows) {
    if (!row.planDate) continue;
    if (!groupMap[row.planDate]) {
      const g = { planDate: row.planDate, rows: [] };
      groupMap[row.planDate] = g;
      groups.push(g);
    }
    groupMap[row.planDate].rows.push(row);
  }

  if (groups.length === 0) {
    return res.status(400).json({ success: false, message: '발주일자가 입력되지 않았습니다.' });
  }

  try {
    const pool = await getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    const savedSeqs = [];
    try {
      for (const group of groups) {
        const { planDate, rows: groupRows } = group;

        const seqResult = await new sql.Request(transaction)
          .input('planDate',       sql.Char(8),    planDate)
          .input('busnsPlaceCode', sql.VarChar(2), BUSNS_PLACE_CODE)
          .query(`
            SELECT ISNULL(
              MAX(CAST(SUBSTRING(Dgoods_Plan_No_Seq, 3, LEN(Dgoods_Plan_No_Seq)) AS INT)),
              0
            ) AS MaxSeq
            FROM dbo.BN_Dgoods_Plan
            WHERE Dgoods_Plan_No_Date = @planDate
              AND Busns_Place_Code    = @busnsPlaceCode
              AND Dgoods_Plan_No_Seq  LIKE 'BP%'
          `);

        const nextSeq = 'BP' + String(seqResult.recordset[0].MaxSeq + 1).padStart(3, '0');

        for (let i = 0; i < groupRows.length; i++) {
          const row = groupRows[i];
          await new sql.Request(transaction)
            .input('busnsPlaceCode', sql.VarChar(2),    BUSNS_PLACE_CODE)
            .input('planDate',       sql.Char(8),        planDate)
            .input('planSeq',        sql.VarChar(5),     nextSeq)
            .input('rowSeq',         sql.Numeric(5, 0),  i + 1)
            .input('empNo',          sql.VarChar(15),    empNo)
            .input('itemCode',       sql.VarChar(15),    row.itemCode)
            .input('qty',            sql.Numeric(13, 2), row.qty)
            .input('price',          sql.Numeric(19, 6), row.price)
            .input('amt',            sql.Numeric(19, 6), row.amt)
            .input('delivrDate',     sql.Char(8),        row.delivrDate || null)
            .input('specialData',    sql.VarChar(800),   row.specialData || null)
            .query(`
              INSERT INTO dbo.BN_Dgoods_Plan (
                Busns_Place_Code, Dgoods_Plan_No_Date, Dgoods_Plan_No_Seq, Dgoods_Plan_Row_Seq,
                Deal_Com_Code, Dgoods_Com_Code, Item_Code,
                Dgoods_Plan_Qty, Dgoods_Plan_Price, Dgoods_Plan_Amt,
                Delivr_Date, Peculiar_Subject,
                Price_Mgmt_Div_Code, Curr_Code, Busns_Dept_Code, Dgoods_Plan_Class_Code,
                Dgoods_Plan_Disp_Seq,
                Ins_Emp_No, Ins_Date_Time, Web_Status
              ) VALUES (
                @busnsPlaceCode, @planDate, @planSeq, @rowSeq,
                @empNo, @empNo, @itemCode,
                @qty, @price, @amt,
                @delivrDate, @specialData,
                '20', 'KRW', 'ZZ', '1',
                @rowSeq,
                @empNo, GETDATE(), '0'
              )
            `);
        }

        savedSeqs.push(nextSeq);
      }
      await transaction.commit();
    } catch (err) {
      await transaction.rollback();
      throw err;
    }

    res.json({ success: true, message: '발주가 저장되었습니다.', planSeqs: savedSeqs });
  } catch (err) {
    console.error('발주 저장 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/plans/:planDate/:planSeq/:rowSeq — 납품계획 수정
router.put('/:planDate/:planSeq/:rowSeq', async (req, res) => {
  const empNo = req.session.empNo;
  const { planDate, planSeq, rowSeq } = req.params;
  const { qty, price, amt, delivrDate, specialData } = req.body;

  try {
    const pool = await getPool();

    const current = await checkPlanStatus(pool, { empNo, planDate, planSeq, rowSeq });
    if (!current) return res.status(404).json({ success: false, message: '해당 납품계획을 찾을 수 없습니다.' });
    if (current.Web_Status === WEB_STATUS.APPROVED) {
      return res.status(403).json({ success: false, message: '승인된 납품계획은 수정할 수 없습니다.' });
    }

    await pool.request()
      .input('qty',          sql.Numeric(13, 2), qty)
      .input('price',        sql.Numeric(19, 6), price)
      .input('amt',          sql.Numeric(19, 6), amt)
      .input('delivrDate',   sql.Char(8),        delivrDate || null)
      .input('specialData',  sql.VarChar(800),   specialData || null)
      .input('empNo',        sql.VarChar(15),    empNo)
      .input('busnsPlaceCode', sql.VarChar(2),   BUSNS_PLACE_CODE)
      .input('planDate',     sql.Char(8),        planDate)
      .input('planSeq',      sql.VarChar(5),     planSeq)
      .input('rowSeq',       sql.Numeric(5, 0),  rowSeq)
      .query(`
        UPDATE dbo.BN_Dgoods_Plan SET
          Dgoods_Plan_Qty   = @qty,
          Dgoods_Plan_Price = @price,
          Dgoods_Plan_Amt   = @amt,
          Delivr_Date       = @delivrDate,
          Peculiar_Subject  = @specialData,
          Upd_Emp_No        = @empNo,
          Upd_Date_Time     = GETDATE(),
          Web_Status        = '3'
        WHERE Deal_Com_Code = @empNo
          AND Busns_Place_Code = @busnsPlaceCode
          AND Dgoods_Plan_No_Date = @planDate
          AND Dgoods_Plan_No_Seq = @planSeq
          AND Dgoods_Plan_Row_Seq = @rowSeq
      `);

    res.json({ success: true, message: '발주가 수정되었습니다.' });
  } catch (err) {
    console.error('납품계획 수정 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/plans/:planDate/:planSeq/:rowSeq — 납품계획 삭제
router.delete('/:planDate/:planSeq/:rowSeq', async (req, res) => {
  const empNo = req.session.empNo;
  const { planDate, planSeq, rowSeq } = req.params;

  try {
    const pool = await getPool();

    const current = await checkPlanStatus(pool, { empNo, planDate, planSeq, rowSeq });
    if (!current) return res.status(404).json({ success: false, message: '해당 납품계획을 찾을 수 없습니다.' });
    if (current.Web_Status === WEB_STATUS.APPROVED) {
      return res.status(403).json({ success: false, message: '승인된 납품계획은 삭제할 수 없습니다.' });
    }

    await pool.request()
      .input('empNo',          sql.VarChar(15), empNo)
      .input('busnsPlaceCode', sql.VarChar(2),  BUSNS_PLACE_CODE)
      .input('planDate',       sql.Char(8),     planDate)
      .input('planSeq',        sql.VarChar(5),  planSeq)
      .input('rowSeq',         sql.Numeric(5, 0), rowSeq)
      .query(`
        DELETE FROM dbo.BN_Dgoods_Plan
        WHERE Deal_Com_Code = @empNo
          AND Busns_Place_Code = @busnsPlaceCode
          AND Dgoods_Plan_No_Date = @planDate
          AND Dgoods_Plan_No_Seq = @planSeq
          AND Dgoods_Plan_Row_Seq = @rowSeq
      `);

    res.json({ success: true, message: '발주가 삭제되었습니다.' });
  } catch (err) {
    console.error('납품계획 삭제 오류:', err);
    res.status(500).json({ success: false, message: '서버 오류가 발생했습니다.' });
  }
});

module.exports = router;
