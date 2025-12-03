@echo off
REM Deploy Trial System to Supabase
REM Run this script to deploy the trial system

echo ========================================
echo   Muscle AI - Trial System Deployment
echo ========================================
echo.

echo Step 1: Checking Supabase CLI...
where supabase >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Supabase CLI not found!
    echo Please install: npm install -g supabase
    pause
    exit /b 1
)
echo [OK] Supabase CLI found
echo.

echo Step 2: Deploying trial system migration...
echo.
echo IMPORTANT: This will create the following in your Supabase database:
echo   - user_trials table
echo   - 5 RPC functions for trial management
echo   - RLS policies for security
echo.
echo Press any key to continue or Ctrl+C to cancel...
pause >nul

echo.
echo Deploying migration...
supabase db push --db-url "%SUPABASE_DB_URL%"

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Migration failed!
    echo.
    echo Manual deployment option:
    echo 1. Open Supabase Dashboard
    echo 2. Go to SQL Editor
    echo 3. Copy contents of: supabase/migrations/create_trial_system.sql
    echo 4. Paste and run in SQL Editor
    echo.
    pause
    exit /b 1
)

echo.
echo [SUCCESS] Trial system deployed successfully!
echo.
echo Next steps:
echo 1. Test RPC functions in Supabase SQL Editor:
echo    SELECT public.get_analysis_status();
echo.
echo 2. Build and test the app:
echo    npm start
echo.
echo 3. Follow testing guide:
echo    See TRIAL_TESTING_GUIDE.md
echo.
echo ========================================
echo   Deployment Complete!
echo ========================================
pause
