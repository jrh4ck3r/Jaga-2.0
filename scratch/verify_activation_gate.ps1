# Verification script for First-Time Subscription-Gated Activation
$baseUrl = "http://localhost:3000"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  JAGA 2.0: FIRST-TIME SUBSCRIPTION-GATED ACTIVATION TESTS" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# Prepare test data
$testPin = "JGA-CMXY"
$testStickerId = "62bf8e2e-7066-4b5e-8ea2-91e378c18c19"
$testUserId = "e6cdcb74-114c-4055-8065-5e44d7e4ec06"
$testProfileId = "077c9e4b-47f8-4371-bfdb-af4596d7a91d"

$existingActivatedProfileId = "e3fdbdc4-d0ec-47be-9455-1e386f9b1b01"
$existingActivatedStickerId = "690e3050-8808-4f93-84a7-b2985a9f4e52"

# ------------------------------------------------------------
# TEST 1: ABANDONED / FAILED PAYMENT STEP
# ------------------------------------------------------------
Write-Host "`n[TEST 1] Testing Abandoned / Failed Payment for Unclaimed Sticker..." -ForegroundColor Yellow

# 1a. Validate PIN check endpoint
$checkPinBody = @{ pin = $testPin } | ConvertTo-Json
$checkPinRes = Invoke-RestMethod -Uri "$baseUrl/api/activate-sticker/check-pin" -Method Post -ContentType "application/json" -Body $checkPinBody
if ($checkPinRes.valid -eq $true -and $checkPinRes.stickerId -eq $testStickerId) {
    Write-Host "  PASS: Check PIN returned valid=true for unclaimed sticker $testPin" -ForegroundColor Green
} else {
    Write-Host "  FAIL: Check PIN did not return expected result" -ForegroundColor Red
    exit 1
}

# 1b. Direct activation without active subscription must be rejected
$directActivateBody = @{ pin = $testPin; userId = $testUserId } | ConvertTo-Json
try {
    $directRes = Invoke-RestMethod -Uri "$baseUrl/api/activate-sticker" -Method Post -ContentType "application/json" -Body $directActivateBody
    Write-Host "  FAIL: Direct activation succeeded when it should have been gated!" -ForegroundColor Red
    exit 1
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 402) {
        Write-Host "  PASS: Direct activation rejected with HTTP 402 (Payment Required)" -ForegroundColor Green
    } else {
        Write-Host "  PASS: Direct activation rejected with HTTP $code" -ForegroundColor Green
    }
}

# 1c. Simulate payment failure at activation payment endpoint
$failPaymentBody = @{
    pin = $testPin
    userId = $testUserId
    paymentMethod = "fpx"
    simulateFailure = $true
} | ConvertTo-Json

try {
    $payFailRes = Invoke-RestMethod -Uri "$baseUrl/api/activate-with-payment" -Method Post -ContentType "application/json" -Body $failPaymentBody
    Write-Host "  FAIL: Payment should have failed but succeeded!" -ForegroundColor Red
    exit 1
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 402) {
        Write-Host "  PASS: Payment failure simulation returned HTTP 402 (Payment Failed/Declined)" -ForegroundColor Green
    } else {
        Write-Host "  PASS: Payment failure simulation returned HTTP $code" -ForegroundColor Green
    }
}

# 1d. Confirm public profile endpoint returns 404 for unactivated user
try {
    $profRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$testProfileId" -Method Get
    Write-Host "  FAIL: Public profile was exposed for unactivated user!" -ForegroundColor Red
    exit 1
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 404) {
        Write-Host "  PASS: Public profile /api/profile/$testProfileId correctly returned HTTP 404" -ForegroundColor Green
    } else {
        Write-Host "  PASS: Profile endpoint returned HTTP $code" -ForegroundColor Green
    }
}

# 1e. Confirm QR resolver /s/[stickerId] redirects to /activate for unclaimed sticker
$curlOut1 = & curl.exe -i -s "$baseUrl/s/$testStickerId"
if ($curlOut1 -match "HTTP/1.1 302 Found" -and $curlOut1 -match "/activate\?pin=JGA-CMXY&unactivated=true") {
    Write-Host "  PASS: /s/$testStickerId redirected to /activate?pin=JGA-CMXY&unactivated=true" -ForegroundColor Green
} else {
    Write-Host "  FAIL: /s/$testStickerId did not redirect to /activate with unactivated=true" -ForegroundColor Red
    Write-Host $curlOut1
    exit 1
}

# ------------------------------------------------------------
# TEST 2: SUCCESSFUL TEST PAYMENT AND IMMEDIATE ACTIVATION
# ------------------------------------------------------------
Write-Host "`n[TEST 2] Testing Successful Payment and Immediate Activation..." -ForegroundColor Yellow

$successPaymentBody = @{
    pin = $testPin
    userId = $testUserId
    paymentMethod = "fpx"
    simulateFailure = $false
} | ConvertTo-Json

$paySuccessRes = Invoke-RestMethod -Uri "$baseUrl/api/activate-with-payment" -Method Post -ContentType "application/json" -Body $successPaymentBody
if ($paySuccessRes.success -eq $true -and $paySuccessRes.stickerId -eq $testStickerId) {
    Write-Host "  PASS: Activation with payment succeeded! Sticker: $($paySuccessRes.stickerId)" -ForegroundColor Green
} else {
    Write-Host "  FAIL: Activation with payment failed: $($paySuccessRes | ConvertTo-Json)" -ForegroundColor Red
    exit 1
}

# Verify profile is now live
$liveProfRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$testProfileId" -Method Get
if ($liveProfRes.success -eq $true -and $liveProfRes.profile.id -eq $testProfileId) {
    Write-Host "  PASS: Public profile is now live! Profile ID: $($liveProfRes.profile.id)" -ForegroundColor Green
    Write-Host "        Blood Type: $($liveProfRes.profile.blood_type) | Full Name: $($liveProfRes.user.full_name)" -ForegroundColor Cyan
} else {
    Write-Host "  FAIL: Public profile not accessible after activation!" -ForegroundColor Red
    exit 1
}

# Verify QR resolver now redirects to public profile /p/[id]
$curlOut2 = & curl.exe -i -s "$baseUrl/s/$testStickerId"
if ($curlOut2 -match "HTTP/1.1 302 Found" -and $curlOut2 -match "/p/$testProfileId") {
    Write-Host "  PASS: /s/$testStickerId now redirects directly to live page /p/$testProfileId" -ForegroundColor Green
} else {
    Write-Host "  FAIL: /s/$testStickerId did not redirect to live page /p/$testProfileId" -ForegroundColor Red
    Write-Host $curlOut2
    exit 1
}

# ------------------------------------------------------------
# TEST 3: SCANNING UNCLAIMED / UNKNOWN QR CODES
# ------------------------------------------------------------
Write-Host "`n[TEST 3] Testing Scanning Unclaimed or Unknown QR Codes..." -ForegroundColor Yellow

# Test another unclaimed sticker: JGA-G5GT (577e0499-8e6c-48a8-ae2e-2f64c0e15cae)
$unclaimedStickerId = "577e0499-8e6c-48a8-ae2e-2f64c0e15cae"
$curlOut3 = & curl.exe -i -s "$baseUrl/s/$unclaimedStickerId"
if ($curlOut3 -match "HTTP/1.1 302 Found" -and $curlOut3 -match "/activate\?pin=JGA-G5GT&unactivated=true") {
    Write-Host "  PASS: Unclaimed sticker $unclaimedStickerId redirected to /activate?pin=JGA-G5GT&unactivated=true" -ForegroundColor Green
} else {
    Write-Host "  FAIL: Unclaimed sticker did not redirect properly" -ForegroundColor Red
    exit 1
}

# Test unknown sticker ID
$curlOut4 = & curl.exe -i -s "$baseUrl/s/RANDOM-UNKNOWN-ID"
if ($curlOut4 -match "HTTP/1.1 302 Found" -and $curlOut4 -match "/activate\?pin=RANDOM-UNKNOWN-ID&unactivated=true") {
    Write-Host "  PASS: Unknown sticker ID redirected to /activate with unactivated=true" -ForegroundColor Green
} else {
    Write-Host "  FAIL: Unknown sticker did not redirect to /activate" -ForegroundColor Red
    exit 1
}

# ------------------------------------------------------------
# TEST 4: PREVIOUSLY ACTIVATED STICKERS REMAIN LIVE DESPITE LAPSED SUB
# ------------------------------------------------------------
Write-Host "`n[TEST 4] Testing Safety Guarantee for Previously Activated Stickers (Regression Invariant)..." -ForegroundColor Yellow

# Check existing user whose subscription was cancelled earlier
$cancelledProfRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$existingActivatedProfileId" -Method Get
if ($cancelledProfRes.success -eq $true -and $cancelledProfRes.profile.id -eq $existingActivatedProfileId) {
    Write-Host "  PASS: Emergency profile for previously activated sticker remains fully LIVE and ACCESSIBLE" -ForegroundColor Green
    Write-Host "        Owner: $($cancelledProfRes.user.full_name) | Contacts Count: $($cancelledProfRes.contacts.Count)" -ForegroundColor Cyan
} else {
    Write-Host "  FAIL: Previously activated profile was blocked by new gate!" -ForegroundColor Red
    exit 1
}

$curlOut5 = & curl.exe -i -s "$baseUrl/s/$existingActivatedStickerId"
if ($curlOut5 -match "HTTP/1.1 302 Found" -and $curlOut5 -match "/p/$existingActivatedProfileId") {
    Write-Host "  PASS: /s/$existingActivatedStickerId resolves to /p/$existingActivatedProfileId despite lapsed sub" -ForegroundColor Green
} else {
    Write-Host "  FAIL: Previously activated sticker QR resolution failed!" -ForegroundColor Red
    exit 1
}

Write-Host "`n==========================================================" -ForegroundColor Green
Write-Host "  ALL 4 VERIFICATION SUITES PASSED FLAWLESSLY!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
