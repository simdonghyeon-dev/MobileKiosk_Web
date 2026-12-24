-- ============================================================================
-- MobileKiosk Agent (iplus MSSQL) - dbo.UNTACT Schema Reference
-- Target DB: IPlus (SQL Server, Korean_Wansung_CI_AS)
-- Note: dbo.UNTACT is managed by the hospital iplus DB.
--       VARCHAR columns in Korean_Wansung_CI_AS store 2 bytes per Korean char;
--       MobileKiosk.Agent enforces PTNTNAME <= 25 chars, RESVMITEM <= 25 chars,
--       and RESVMEMO <= 200 chars, and binds NVarChar parameters safely.
-- ============================================================================

IF OBJECT_ID(N'dbo.UNTACT', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UNTACT
    (
        UNTACT_ID    BIGINT        IDENTITY(1, 1) NOT NULL,
        HOSPCODE     VARCHAR(2)    NOT NULL,
        PTNTIDNO     VARCHAR(13)   NOT NULL,
        REGDATE      VARCHAR(10)   NOT NULL, -- 'yyyy-MM-dd' (KST)
        REGTIME      VARCHAR(5)    NOT NULL, -- 'HH:mm' (KST)
        STATUS       INT           NOT NULL CONSTRAINT DF_UNTACT_STATUS DEFAULT (0), -- 0:대기, 1:접수, 2:호출, 3:진료중, 4:완료, 9:취소
        REGDATETIME  DATETIME2(0)  NOT NULL CONSTRAINT DF_UNTACT_REGDATETIME DEFAULT (SYSDATETIME()),
        USERID       VARCHAR(20)   NOT NULL CONSTRAINT DF_UNTACT_USERID DEFAULT ('UNTACT'),
        PTNTNAME     VARCHAR(50)   NOT NULL,
        RESVMEMO     VARCHAR(500)  NOT NULL CONSTRAINT DF_UNTACT_RESVMEMO DEFAULT (''),
        RESVMITEM    VARCHAR(50)   NOT NULL CONSTRAINT DF_UNTACT_RESVMITEM DEFAULT (''),
        RESVDOCT     VARCHAR(30)   NOT NULL CONSTRAINT DF_UNTACT_RESVDOCT DEFAULT (''),
        PTNTMOBL     VARCHAR(15)   NOT NULL, -- digits only (e.g. 01012345678)
        PTNTTYPE     VARCHAR(10)   NOT NULL CONSTRAINT DF_UNTACT_PTNTTYPE DEFAULT ('EXISTING'),
        WAITNUM      INT           NOT NULL,
        ISCALLED     BIT           NOT NULL CONSTRAINT DF_UNTACT_ISCALLED DEFAULT (0),
        CALLMSG      VARCHAR(200)  NOT NULL CONSTRAINT DF_UNTACT_CALLMSG DEFAULT (''),
        CALLEDDATE   DATETIME2(0)  NULL,
        MODIFYDATE   DATETIME2(0)  NOT NULL CONSTRAINT DF_UNTACT_MODIFYDATE DEFAULT (SYSDATETIME()),

        CONSTRAINT PK_UNTACT PRIMARY KEY CLUSTERED (UNTACT_ID ASC)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'UX_UNTACT_DAILY_PTNT'
      AND object_id = OBJECT_ID(N'dbo.UNTACT')
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_UNTACT_DAILY_PTNT
        ON dbo.UNTACT (HOSPCODE, REGDATE, PTNTIDNO)
        WHERE STATUS <> 9;
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_UNTACT_QUEUE_ORDER'
      AND object_id = OBJECT_ID(N'dbo.UNTACT')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_UNTACT_QUEUE_ORDER
        ON dbo.UNTACT (HOSPCODE, REGDATE, RESVMITEM, STATUS, REGDATETIME, UNTACT_ID);
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = N'IX_UNTACT_MOBILE_LOOKUP'
      AND object_id = OBJECT_ID(N'dbo.UNTACT')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_UNTACT_MOBILE_LOOKUP
        ON dbo.UNTACT (HOSPCODE, REGDATE, PTNTMOBL, STATUS)
        INCLUDE (PTNTNAME, WAITNUM, RESVMITEM, RESVDOCT, REGTIME, ISCALLED, CALLMSG, REGDATETIME);
END;
GO

-- ============================================================================
-- [Optional Performance Guide] dbo.PMCPTNT SARGable Phone Lookup Index
-- ============================================================================
-- ALTER TABLE dbo.PMCPTNT
--     ADD PTNTMOBL_DIGITS AS REPLACE(REPLACE(LTRIM(RTRIM(PTNTMOBL)), '-', ''), ' ', '') PERSISTED;
--
-- CREATE NONCLUSTERED INDEX IX_PMCPTNT_HOSPCODE_MOBL_DIGITS
--     ON dbo.PMCPTNT (HOSPCODE, PTNTMOBL_DIGITS)
--     INCLUDE (PTNTIDNO, PTNTNAME, PTNTBITH, PTNTMOBL);
-- ============================================================================
