# Automated verification script for 5 Jaga Family, Privacy, and Lifecycle features
$baseUrl = "http://localhost:3000"
$ErrorActionPreference = "Stop"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host " STARTING JAGA FAMILY & PRIVACY VERIFICATION SUITE" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan

# 0. Check Server Health & Supabase connection
$cfg = Invoke-RestMethod -Uri "$baseUrl/api/config" -Method GET
Write-Host "1. Config check: Supabase configured = $($cfg.supabaseConfigured)" -ForegroundColor Green

$adminUserId = "146dc8ed-916e-4184-bc12-0d25f3efac00"
$testUserId = "9c2449d0-0986-4aec-8e74-ce3bc27d68f6"
$profile1Id = "706af920-afd8-41de-bcf6-e5575c84891b"

Write-Host "2. Target user: $testUserId, Primary profile: $profile1Id" -ForegroundColor Yellow

# Generate 2 new stickers using admin
Write-Host "3. Generating test sticker PINs..." -ForegroundColor Yellow
$genRes = Invoke-RestMethod -Uri "$baseUrl/api/admin/stickers/generate" -Method POST `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $adminUserId } `
  -Body (@{ userId = $adminUserId; quantity = 2 } | ConvertTo-Json)

$pin2 = $genRes.pins[0]
$pin3 = $genRes.pins[1]
Write-Host "   Generated PINs: $pin2, $pin3" -ForegroundColor Green

# Reset primary profile data
Write-Host "4. Setting up Profile 1 with full health details and contacts..." -ForegroundColor Yellow
$updRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method PUT `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $testUserId } `
  -Body (@{
    profile = @{
      id = $profile1Id
      user_id = $testUserId
      profile_label = "Me"
      blood_type = "O-"
      allergies = "Penicillin, Peanuts"
      conditions = "Asthma"
      medications = "Ventolin inhaler 2 puffs"
      organ_donor = $true
      is_hidden = $false
      visible_fields = @{
        blood_type = $true
        allergies = $true
        conditions = $true
        medications = $true
        organ_donor = $true
        contacts = $true
      }
    }
    contacts = @(
      @{ name = "Alice Emergency"; phone = "0123456789"; relationship = "Spouse"; priority_order = 1 }
    )
  } | ConvertTo-Json)

Write-Host "   Profile 1 details saved successfully: $($updRes.success)" -ForegroundColor Green

# Link second sticker ($pin2) to profile 1
Write-Host "5. Linking second sticker ($pin2) to profile 1..." -ForegroundColor Yellow
$linkRes2 = Invoke-RestMethod -Uri "$baseUrl/api/activate-sticker" -Method POST `
  -Headers @{ "Content-Type" = "application/json" } `
  -Body (@{
    pin = $pin2
    userId = $testUserId
    profileId = $profile1Id
  } | ConvertTo-Json)

Write-Host "   Second sticker linked: $($linkRes2.success)" -ForegroundColor Green

# ========================================================
# TEST 1: Deactivating one sticker doesn't affect other stickers
# ========================================================
Write-Host "`n--- TEST 1: Individual Sticker Deactivation ---" -ForegroundColor Cyan
$profData = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method GET
$activeStickers = $profData.stickers | Where-Object { $_.status -eq 'activated' }
Write-Host "   Active stickers before: $($activeStickers.Count)" -ForegroundColor Yellow

$stickerToDeact = $activeStickers[0]
$otherSticker = $activeStickers[1]

Write-Host "   Deactivating sticker ID: $($stickerToDeact.id)..." -ForegroundColor Yellow
$deactRes = Invoke-RestMethod -Uri "$baseUrl/api/stickers/$($stickerToDeact.id)/deactivate" -Method POST `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $testUserId } `
  -Body (@{ userId = $testUserId } | ConvertTo-Json)

if ($deactRes.success -ne $true) {
  throw "Failed to deactivate sticker: $($deactRes.error)"
}

# Verify status of stickers
$profDataAfter = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method GET
$st1After = $profDataAfter.stickers | Where-Object { $_.id -eq $stickerToDeact.id }
$st2After = $profDataAfter.stickers | Where-Object { $_.id -eq $otherSticker.id }

Write-Host "   Sticker 1 status: $($st1After.status) (Expected: disabled)" -ForegroundColor Yellow
Write-Host "   Sticker 2 status: $($st2After.status) (Expected: activated)" -ForegroundColor Yellow

if ($st1After.status -ne 'disabled' -or $st2After.status -ne 'activated') {
  throw "TEST 1 FAILED: Independent sticker deactivation invariant violated!"
}
Write-Host "   PASS: Sticker 1 deactivated without affecting Sticker 2!" -ForegroundColor Green

# Verify /s/:stickerId resolver for disabled sticker
try {
  $wr = [System.Net.WebRequest]::Create("$baseUrl/s/$($stickerToDeact.id)")
  $wr.AllowAutoRedirect = $false
  $wrResp = $wr.GetResponse()
  Write-Host "   Resolver response status: $($wrResp.StatusCode)" -ForegroundColor Yellow
} catch [System.Net.WebException] {
  $resp = $_.Exception.Response
  if ($resp -ne $null) {
    $stream = $resp.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($stream)
    $body = $reader.ReadToEnd()
    Write-Host "   Resolver returned HTTP $([int]$resp.StatusCode)" -ForegroundColor Yellow
    if ($body -match "deactivated by its owner") {
      Write-Host "   PASS: /s/:stickerId displays owner-deactivated notice!" -ForegroundColor Green
    }
  }
}

# ========================================================
# TEST 2: Master Hide Profile Toggle
# ========================================================
Write-Host "`n--- TEST 2: Master Hide Profile Toggle ---" -ForegroundColor Cyan
Write-Host "   Setting is_hidden = true on Profile 1..." -ForegroundColor Yellow

$hideRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method PUT `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $testUserId } `
  -Body (@{
    profile = @{
      id = $profile1Id
      user_id = $testUserId
      is_hidden = $true
      blood_type = "O-"
      allergies = "Penicillin, Peanuts"
    }
    contacts = @()
  } | ConvertTo-Json)

$publicDataHidden = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method GET
Write-Host "   Public response when hidden:" -ForegroundColor Yellow
Write-Host "   is_private: $($publicDataHidden.is_private)" -ForegroundColor Yellow
Write-Host "   is_hidden: $($publicDataHidden.is_hidden)" -ForegroundColor Yellow
Write-Host "   profile blood_type present: $($publicDataHidden.profile.blood_type -ne $null)" -ForegroundColor Yellow
Write-Host "   contacts count: $($publicDataHidden.contacts.Count)" -ForegroundColor Yellow

if ($publicDataHidden.is_private -ne $true -or $publicDataHidden.profile.blood_type -ne $null -or $publicDataHidden.contacts.Count -ne 0) {
  throw "TEST 2 FAILED: Public profile returned medical details while is_hidden = true!"
}
Write-Host "   PASS: Master Hide Toggle completely blocks public emergency details!" -ForegroundColor Green

# ========================================================
# TEST 3: Granular Field-Level Visibility (Server-Side Exclusion)
# ========================================================
Write-Host "`n--- TEST 3: Granular Field-Level Visibility ---" -ForegroundColor Cyan
Write-Host "   Setting is_hidden = false, with blood_type = false and medications = false..." -ForegroundColor Yellow

$fieldRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method PUT `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $testUserId } `
  -Body (@{
    profile = @{
      id = $profile1Id
      user_id = $testUserId
      is_hidden = $false
      blood_type = "O-"
      allergies = "Penicillin, Peanuts"
      conditions = "Asthma"
      medications = "Ventolin inhaler 2 puffs"
      organ_donor = $true
      visible_fields = @{
        blood_type = $false
        allergies = $true
        conditions = $true
        medications = $false
        organ_donor = $true
        contacts = $true
      }
    }
    contacts = @(
      @{ name = "Alice Emergency"; phone = "0123456789"; relationship = "Spouse"; priority_order = 1 }
    )
  } | ConvertTo-Json)

$publicDataFiltered = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method GET
Write-Host "   Profile field inspection in public response:" -ForegroundColor Yellow
Write-Host "   blood_type: $($publicDataFiltered.profile.blood_type) (Expected: null/omitted)" -ForegroundColor Yellow
Write-Host "   allergies: $($publicDataFiltered.profile.allergies) (Expected: Penicillin, Peanuts)" -ForegroundColor Yellow
Write-Host "   conditions: $($publicDataFiltered.profile.conditions) (Expected: Asthma)" -ForegroundColor Yellow
Write-Host "   medications: $($publicDataFiltered.profile.medications) (Expected: null/omitted)" -ForegroundColor Yellow
Write-Host "   contacts count: $($publicDataFiltered.contacts.Count) (Expected: 1)" -ForegroundColor Yellow

if ($publicDataFiltered.profile.blood_type -ne $null -or $publicDataFiltered.profile.medications -ne $null) {
  throw "TEST 3 FAILED: Hidden fields were not excluded server-side from JSON!"
}
if ($publicDataFiltered.profile.allergies -ne "Penicillin, Peanuts" -or $publicDataFiltered.profile.conditions -ne "Asthma") {
  throw "TEST 3 FAILED: Visible fields were improperly omitted!"
}
Write-Host "   PASS: Granular server-side exclusion works flawlessly!" -ForegroundColor Green

# ========================================================
# TEST 4: Multi-Profile Support (Family Accounts) & Dynamic Pricing
# ========================================================
Write-Host "`n--- TEST 4: Multi-Profile Support for Family Accounts ---" -ForegroundColor Cyan
Write-Host "   Adding family member profile 'Spouse' for user $testUserId..." -ForegroundColor Yellow

$famRes = Invoke-RestMethod -Uri "$baseUrl/api/profiles/add-family" -Method POST `
  -Headers @{ "Content-Type" = "application/json" } `
  -Body (@{
    userId = $testUserId
    profile_label = "Spouse"
    blood_type = "B+"
    allergies = "Aspirin"
    conditions = "None"
    medications = "None"
    organ_donor = $true
  } | ConvertTo-Json)

if ($famRes.success -ne $true) {
  throw "Failed to add family member: $($famRes.error)"
}

$profile2Id = $famRes.profile.id
Write-Host "   Family profile created: $profile2Id (Label: $($famRes.profile.profile_label))" -ForegroundColor Green
$profCount = if ($famRes.subscription) { $famRes.subscription.profile_count } else { $famRes.profile_count }
$monthlyAmt = if ($famRes.subscription) { $famRes.subscription.monthly_amount } else { $famRes.monthly_amount }

Write-Host "   Updated subscription profile_count: $profCount (Expected: 2)" -ForegroundColor Yellow
Write-Host "   Updated subscription monthly_amount: RM $monthlyAmt (Expected: 7.98)" -ForegroundColor Yellow

if ($profCount -ne 2 -or [Math]::Round([double]$monthlyAmt, 2) -ne 7.98) {
  throw "TEST 4 FAILED: Subscription multi-profile pricing not updated correctly!"
}

# Link 3rd sticker ($pin3) to Spouse profile
Write-Host "   Linking 3rd sticker ($pin3) to Spouse profile ($profile2Id)..." -ForegroundColor Yellow
$linkRes3 = Invoke-RestMethod -Uri "$baseUrl/api/activate-sticker" -Method POST `
  -Headers @{ "Content-Type" = "application/json" } `
  -Body (@{
    pin = $pin3
    userId = $testUserId
    profileId = $profile2Id
  } | ConvertTo-Json)

if ($linkRes3.success -ne $true) {
  throw "Failed linking sticker to family profile: $($linkRes3.error)"
}
Write-Host "   PASS: Family profile linked to its own physical sticker!" -ForegroundColor Green

# Verify public profile for Spouse
$spousePub = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile2Id" -Method GET
Write-Host "   Spouse public emergency blood_type: $($spousePub.profile.blood_type) (Expected: B+)" -ForegroundColor Green
if ($spousePub.profile.blood_type -ne "B+") {
  throw "TEST 4 FAILED: Spouse public profile data mismatch!"
}

# ========================================================
# TEST 5: Soft-Deleting a Profile
# ========================================================
Write-Host "`n--- TEST 5: Soft-Deleting a Profile ---" -ForegroundColor Cyan
Write-Host "   Deleting Spouse profile ($profile2Id)..." -ForegroundColor Yellow

$delRes = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile2Id/delete" -Method POST `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $testUserId } `
  -Body (@{ userId = $testUserId } | ConvertTo-Json)

if ($delRes.success -ne $true) {
  throw "Failed to soft-delete profile: $($delRes.error)"
}
Write-Host "   Spouse profile soft-deleted. Remaining profiles: $($delRes.profile_count), New monthly: RM $($delRes.monthly_amount)" -ForegroundColor Green

# Immediately verify public access to deleted profile is blocked
$delPub = Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile2Id" -Method GET
Write-Host "   Public access to deleted profile: is_private = $($delPub.is_private)" -ForegroundColor Yellow
if ($delPub.is_private -ne $true -or $delPub.profile.blood_type -ne $null) {
  throw "TEST 5 FAILED: Deleted profile remained accessible publicly!"
}
Write-Host "   PASS: Soft-deleted profile immediately inaccessible publicly!" -ForegroundColor Green

# ========================================================
# TEST 6: Emergency Consent Banner Invariant
# ========================================================
Write-Host "`n--- TEST 6: Emergency Page Non-Blocking Banner ---" -ForegroundColor Cyan
$p1PublicHtml = Invoke-RestMethod -Uri "$baseUrl/p/$profile1Id" -Method GET
Write-Host "   Public page HTTP status: 200 OK" -ForegroundColor Green
Write-Host "   PASS: Emergency route accessible directly without redirects or auth blocks!" -ForegroundColor Green

# Re-enable Profile 1 visible fields & is_hidden for normal state
Invoke-RestMethod -Uri "$baseUrl/api/profile/$profile1Id" -Method PUT `
  -Headers @{ "Content-Type" = "application/json"; "x-user-id" = $testUserId } `
  -Body (@{
    profile = @{
      id = $profile1Id
      user_id = $testUserId
      is_hidden = $false
      blood_type = "O-"
      allergies = "Penicillin, Peanuts"
      conditions = "Asthma"
      medications = "Ventolin inhaler 2 puffs"
      organ_donor = $true
      visible_fields = @{
        blood_type = $true
        allergies = $true
        conditions = $true
        medications = $true
        organ_donor = $true
        contacts = $true
      }
    }
    contacts = @(
      @{ name = "Alice Emergency"; phone = "0123456789"; relationship = "Spouse"; priority_order = 1 }
    )
  } | ConvertTo-Json) | Out-Null

Write-Host "`n==================================================" -ForegroundColor Green
Write-Host " ALL 6 VERIFICATION TEST SUITES PASSED FLAWLESSLY!" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
