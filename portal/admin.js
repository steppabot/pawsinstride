// ========================================
// SUPABASE
// ========================================

const SUPABASE_URL =
    "https://xyhndwopvlmnxjkthtkl.supabase.co";


const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_U3OIYatZuBUe8Y6Vq0DS2w_IMacau2j";


const supabaseClient =
    supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY
    );

// ========================================
// CONSTANTS
// ========================================

const PROFILE_PHOTO_BUCKET =
    "profile-photos";

const VISIT_MEDIA_BUCKET =
    "visit-media";


const MAX_VISIT_MEDIA_SIZE =
    10 * 1024 * 1024;

const MAX_PHOTO_SIZE =
    5 * 1024 * 1024;

// A picked photo is cropped to a small square before it is saved (photo-cover.js), so its own size
// does not matter. Only something far bigger than any phone photo is turned away, because the
// phone could not open it.
const MAX_PHOTO_ORIGINAL_SIZE = 40 * 1024 * 1024;


const ALLOWED_PHOTO_TYPES = [

    "image/jpeg",
    "image/png",
    "image/webp"

];

// ========================================
// STATE
// ========================================

let currentUser =
    null;


let currentProfile =
    null;


let currentHousehold =
    null;


let allProfiles =
    [];


let allPets =
    [];


let allVisits =
    [];


let allVisitPets =
    [];


let allHouseholds =
    [];


let allPropertyAccess =
    [];


let allVisitReports =
    [];


let allVisitWalks =
    [];

// ========================================
// WALK GPS TRACKING STATE
// ========================================

let activeWalkGpsTracker =
    null;


let activeWalkUiTimer =
    null;


const WALK_GPS_MAX_ACCURACY_METERS =
    50;


const WALK_GPS_MIN_SEGMENT_METERS =
    3;


const WALK_GPS_MAX_SPEED_MPS =
    5.5;

let activeVisitReportVisitId =
    null;


let pendingVisitReportPhotos =
    [];

// A framing chosen with Adjust Cover on a photo that isn't uploaded yet.
// Kept per photo (so it follows the photo when the order changes) and saved once the photo is uploaded.
const pendingVisitPhotoCovers =
    new WeakMap();


let pendingVisitRouteFiles =
    [];


let activeVisitReportMedia =
    [];

let selectedAdminDate =
    null;


const adminNow =
    new Date();


let adminCalendarYear =
    adminNow.getFullYear();


let adminCalendarMonth =
    adminNow.getMonth();


let pendingAdminPhotoFile =
    null;


let adminPhotoPreviewObjectUrl =
    null;


const adminProfilePhotoUrlCache =
    new Map();



// ========================================
// LOAD ADMIN DASHBOARD
// ========================================

async function loadAdminDashboard(options = {}) {

    // background = the screen is already showing saved data (fast start);
    // this run only refreshes it from the server.
    const background =
        Boolean(options.background);


    const content =
        document.getElementById(
            "admin-content"
        );


    const loading =
        document.getElementById(
            "admin-loading"
        );


    if (
        !content ||
        !loading
    ) {

        return;

    }



    // ========================================
    // SESSION
    // ========================================

    const {

        data: {
            session
        },

        error: sessionError

    } =
        await supabaseClient
            .auth
            .getSession();



    if (sessionError) {


        console.error(
            "Admin session error:",
            sessionError
        );


        loading.textContent = "There was a problem loading your login session."; loading.dataset.pisTone = "error";


        return;

    }



    if (!session) {


        window.location.href =
            "./login.html";


        return;

    }



    currentUser =
        session.user;



    // ========================================
    // CURRENT PROFILE
    // ========================================
    
    let profile =
        null;
    
    
    // ========================================
    // OFFLINE ADMIN PROFILE
    // ========================================
    
    const isOfflineAdminDevice =
        navigator.onLine === false &&
        window.localStorage.getItem(
            "paws-in-stride-admin-device"
        ) ===
            "true";
    
    
    if (
        isOfflineAdminDevice
    ) {
    
        console.log(
            "Offline admin device detected. Skipping remote profile lookup."
        );
    
    
        profile = {
            id:
                currentUser.id,
            role:
                window.localStorage.getItem(
                    "paws-in-stride-staff-role"
                ) === "employee"
                    ? "employee"
                    : "admin",
            full_name:
                "Admin",
            email:
                currentUser.email ||
                null,
            phone:
                null,
            profile_photo_path:
                null
        };
    
    }
    
    
    // ========================================
    // ONLINE ADMIN PROFILE
    // ========================================
    
    else {
    
        const {
    
            data: profileData,
    
            error: profileError
    
        } =
            await supabaseClient
                .from("profiles")
                .select("*")
                .eq(
                    "id",
                    currentUser.id
                )
                .single();
    
    
        if (
            profileError
        ) {
    
            console.error(
                "Admin profile error:",
                profileError
            );
    
    
            loading.textContent = "We couldn't load your account profile."; loading.dataset.pisTone = "error";
    
    
            return;
    
        }
    
    
        profile =
            profileData;
    
    
        // ========================================
        // ADMIN SECURITY CHECK
        // ========================================
    
        const staffRole =
            String(
                profile.role ||
                ""
            )
                .trim()
                .toLowerCase();

        if (
            staffRole !== "admin" &&
            staffRole !== "employee"
        ) {
            window.localStorage.removeItem(
                "paws-in-stride-admin-device"
            );
            window.localStorage.removeItem(
                "paws-in-stride-staff-role"
            );
    
    
            window.location.href =
                "./dashboard.html";
    
    
            return;
    
        }
    
    
        // ========================================
        // REMEMBER VERIFIED ADMIN DEVICE
        // ========================================
    
        window.localStorage.setItem(
            "paws-in-stride-admin-device",
            "true"
        );

        window.localStorage.setItem(
            "paws-in-stride-staff-role",
            staffRole
        );
    
    
        await ensureAdminPushSubscription();
    
    }
    
    
    // ========================================
    // SET CURRENT PROFILE
    // ========================================
    
    currentProfile =
        profile;

    // Team accounts: "admin" sees everything, "employee" only their
    // assigned visits (the database enforces this too).
    window.PIS_STAFF_ROLE =
        String(profile.role || "admin").trim().toLowerCase() === "employee"
            ? "employee"
            : "admin";

    document.body.classList.toggle(
        "pis-employee",
        window.PIS_STAFF_ROLE === "employee"
    );

    
    // ========================================
    // ADMIN HOUSEHOLD
    // ========================================

    const {

        data: household,

        error: householdError

    } =
        await supabaseClient
            .from("households")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .maybeSingle();



    if (householdError) {


        console.error(
            "Admin household error:",
            householdError
        );

    }



    currentHousehold =
        household ||
        null;

    // Remember who is signed in so the next app start can show the
    // dashboard instantly from this device's saved copy.
    try {
        localStorage.setItem(
            ADMIN_FAST_START_KEY,
            JSON.stringify({
                user_id: currentUser.id,
                profile: currentProfile,
                household: currentHousehold,
                saved_at: new Date().toISOString()
            })
        );
    } catch (error) {
        console.warn("Fast start profile not saved:", error);
    }


    // ========================================
    // LOAD BUSINESS DATA
    // ========================================
    
    const ADMIN_OFFLINE_DATA_KEY =
        "paws-in-stride-admin-offline-data";
    
    
    function loadAdminOfflineData() {
    
        try {
    
    
            const savedData =
                localStorage.getItem(
                    ADMIN_OFFLINE_DATA_KEY
                );
    
    
            if (
                !savedData
            ) {
    
                return null;
    
            }
    
    
            return JSON.parse(
                savedData
            );
    
    
        } catch (
            error
        ) {
    
    
            console.error(
                "Unable to load offline admin data:",
                error
            );
    
    
            return null;
    
        }
    
    }
    
    
    function saveAdminOfflineData() {
    
        try {
    
    
            localStorage.setItem(
    
                ADMIN_OFFLINE_DATA_KEY,
    
                JSON.stringify({
    
                    profiles:
                        allProfiles,
    
                    pets:
                        allPets,
    
                    visits:
                        allVisits,
    
                    households:
                        allHouseholds,
    
                    propertyAccess:
                        allPropertyAccess,
    
                    visitReports:
                        allVisitReports,
                    visitWalks:
                        allVisitWalks,
                    visitPets:
                        allVisitPets,
                    owner_id:
                        currentUser?.id || null,
                    saved_at:
                        new Date()
                            .toISOString()
    
                })
    
            );
    
    
        } catch (
            error
        ) {
    
    
            console.error(
                "Unable to save offline admin data:",
                error
            );
    
        }
    
    }
    
    
    let businessDataLoadedFromServer =
        false;

    const visitsLoadAskedAt =
        Date.now();
    
    
    const [
    
        profilesResult,
        petsResult,
        visitsResult,
        householdsResult,
        propertyAccessResult,
        visitReportsResult
    
    ] =
        await Promise.all([
    
    
            supabaseClient
                .from("profiles")
                .select(
                    "id, full_name, email, phone, role, profile_photo_path, pricing_tier, legacy_discount_active, legacy_discount_percent"
                ),
    
    
            supabaseClient
                .from("pets")
                .select(
                    "id, client_id, name, breed, gender, birthday, feeding_notes, care_notes, photo_path"
                ),
    
    
            supabaseClient
                .from("visits")
                .select("*")
                .order(
                    "visit_date",
                    {
                        ascending:
                            true
                    }
                ),
    
    
            supabaseClient
                .from("households")
                .select(
                    "client_id, street_address, address_line_2, city, state, zip_code, preferred_contact_method, emergency_contact_name, emergency_contact_phone, home_notes"
                ),
    
    
            supabaseClient
                .from("property_access")
                .select(
                    "client_id, gate_code, door_code, key_instructions, alarm_instructions, parking_instructions, other_access_notes"
                ),
    
    
            supabaseClient
                .from("visit_reports")
                .select(
                    "id, visit_id, created_by, notes, fed, fresh_water, pee, poop, created_at, updated_at, published_at"
                )
    
        ]);
    
    // ========================================
    // SERVER VISITS AVAILABLE
    // ========================================
    
    if (
        !visitsResult.error
    ) {
    
    
        if (
            profilesResult.error
        ) {
    
    
            console.error(
                "Admin profiles error:",
                profilesResult.error
            );
    
        }
    
    
        if (
            petsResult.error
        ) {
    
    
            console.error(
                "Admin pets error:",
                petsResult.error
            );
    
        }
    
    
        if (
            householdsResult.error
        ) {
    
    
            console.error(
                "Admin households error:",
                householdsResult.error
            );
    
        }
    
    
        if (
            propertyAccessResult.error
        ) {
    
    
            console.error(
                "Admin property access error:",
                propertyAccessResult.error
            );
    
        }
    
    
        if (
            visitReportsResult.error
        ) {
    
    
            console.error(
                "Admin visit reports error:",
                visitReportsResult.error
            );
    
        }
    
    
        allProfiles =
            profilesResult.data ||
            [];
    
    
        allPets =
            petsResult.data ||
            [];
    
    
        const visitsBeforeLoad =
            new Map((allVisits || []).map(visit => [String(visit.id), visit]));

        allVisits =
            visitsResult.data ||
            [];

        keepAdminVisitsChangedSince(
            visitsBeforeLoad,
            visitsLoadAskedAt
        );
    
    
        allHouseholds =
            householdsResult.data ||
            [];
    
    
        allPropertyAccess =
            propertyAccessResult.data ||
            [];
    
    
        allVisitReports =
            visitReportsResult.data ||
            [];
    
    
        businessDataLoadedFromServer =
            true;
    
    
        // ========================================
        // SAVE CURRENT SERVER DATA FOR OFFLINE USE
        // ========================================
    
        saveAdminOfflineData();
    
    
    } else {
    
    
        console.warn(
            "Admin business data could not be loaded from the server. Trying offline copy.",
            visitsResult.error
        );
    
    
        // ========================================
        // SERVER UNAVAILABLE
        // RESTORE LAST SAVED DEVICE COPY
        // ========================================
    
        const offlineData =
            loadAdminOfflineData();
    
    
        if (
            !offlineData ||
            !Array.isArray(
                offlineData.visits
            )
        ) {
    
    
            loading.textContent = "We couldn't load the service calendar."; loading.dataset.pisTone = "error";
    
    
            return;
    
        }
    
    
        allProfiles =
            Array.isArray(
                offlineData.profiles
            )
                ? offlineData.profiles
                : [];
    
    
        allPets =
            Array.isArray(
                offlineData.pets
            )
                ? offlineData.pets
                : [];
    
    
        allVisits =
            offlineData.visits;
    
    
        allHouseholds =
            Array.isArray(
                offlineData.households
            )
                ? offlineData.households
                : [];
    
    
        allPropertyAccess =
            Array.isArray(
                offlineData.propertyAccess
            )
                ? offlineData.propertyAccess
                : [];
    
    
        allVisitReports =
            Array.isArray(
                offlineData.visitReports
            )
                ? offlineData.visitReports
                : [];
    
    
        console.log(
            "Admin dashboard restored from offline device data:",
            offlineData.saved_at ||
            "unknown save time"
        );

        // Boarding stays as this phone last saw them.
        restoreAdminBoardingStays(currentUser?.id);
    
    }
    
    
    // ========================================
    // RESTORE PENDING LOCAL VISIT STATES
    // ========================================
    //
    // The cached business-data snapshot may still
    // contain an older server state such as
    // "scheduled". Re-apply any unsynced actions
    // saved on this device before rendering.
    // ========================================
    
    for (
        const visit of
        allVisits
    ) {
    
        // ========================================
        // PENDING CHECK IN
        // ========================================
    
        const pendingCheckIn =
            loadPendingVisitCheckIn(
                visit.id
            );
    
    
        if (
            pendingCheckIn
        ) {
    
            visit.status =
                "checked_in";
    
    
            visit.checked_in_at =
                pendingCheckIn
                    .checked_in_at;
    
    
            visit.completed_at =
                null;
    
        }
    
    
        // ========================================
        // PENDING VISIT FINISH
        // ========================================
    
        const pendingVisitFinish =
            loadPendingVisitFinish(
                visit.id
            );
    
    
        if (
            pendingVisitFinish
        ) {
    
            visit.status =
                "completed";
    
    
            visit.completed_at =
                pendingVisitFinish
                    .completed_at;
    
        }
    
    }

    // ========================================
    // LOAD WALK TRACKING SESSIONS
    // ========================================
    
    const {
    
        data: visitWalks,
    
        error: visitWalksError
    
    } =
        await supabaseClient
            .from(
                "visit_walks"
            )
            .select("*")
            .order(
                "started_at",
                {
                    ascending:
                        true
                }
            );
    
    
    // ========================================
    // START WITH SERVER WALKS WHEN AVAILABLE
    // ========================================
    
    if (
        visitWalksError
    ) {
    
    
        console.error(
            "Admin visit walks error:",
            visitWalksError
        );
    
    
        allVisitWalks =
            [];
    
    
    } else {
    
    
        allVisitWalks =
            visitWalks ||
            [];
    
    }
    
    
    // ========================================
    // RESTORE LOCAL WALKS FROM THIS DEVICE
    // ========================================
    
    for (
        const visit of
        allVisits
    ) {
    
    
        const localWalk =
            loadLocalVisitWalk(
                visit.id
            );
    
    
        if (
            !localWalk
        ) {
    
            continue;
    
        }
    
    
        const serverWalk =
            allVisitWalks.find(
    
                item =>
    
                    Number(
                        item.visit_id
                    ) ===
                    Number(
                        visit.id
                    )
    
            );
    
    
        // ========================================
        // SERVER ALREADY HAS COMPLETED WALK
        // LOCAL COPY IS STALE
        // ========================================
    
        if (
            serverWalk?.status ===
            "completed"
        ) {
    
    
            clearLocalVisitWalk(
                visit.id
            );
    
    
            continue;
    
        }
    
    
        // ========================================
        // PENDING LOCAL FINISH MUST WIN
        // UNTIL IT HAS BEEN SYNCED
        // ========================================
    
        const pendingLocalFinish =
            loadPendingWalkFinish(
                localWalk.id
            );
    
    
        if (
            pendingLocalFinish
        ) {
    
    
            replaceAdminVisitWalk(
                localWalk
            );
    
    
            continue;
    
        }
    
    
        // ========================================
        // RESTORE ACTIVE LOCAL WALK
        // ========================================
    
        if (
            localWalk.status ===
            "in_progress"
        ) {
    
    
            replaceAdminVisitWalk(
                localWalk
            );
    
        }
    
    }
    
    
    // ========================================
    // AUTO-SYNC SAVED CHECK-INS,
    // WALKS, AND VISITS ON PAGE LOAD
    // ========================================
    
    if (
        navigator.onLine
    ) {
    
    
        await syncAllPendingVisitCheckIns(
            false
        );
    
    
        await syncAllPendingWalkFinishes();
    
    
        await syncAllPendingVisitFinishes();
    
    }
    
    // ========================================
    // LOAD PETS ATTACHED TO VISITS
    // ========================================

    let freshVisitPets =
        [];
    const visitIds =
        allVisits.map(
            visit =>
                visit.id
        );



    if (
        visitIds.length >
        0
    ) {


        const {

            data: visitPets,

            error: visitPetsError

        } =
            await supabaseClient
                .from("visit_pets")
                .select(
                    "visit_id, pet_id, is_primary, additional_pet_fee"
                )
                .in(
                    "visit_id",
                    visitIds
                );



        if (
            visitPetsError
        ) {


            console.error(
                "Admin visit pets error:",
                visitPetsError
            );


        } else {
            freshVisitPets =
                visitPets ||
                [];
        }

    }



    allVisitPets =
        freshVisitPets.length || !visitIds.length
            ? freshVisitPets
            : allVisitPets;

    // ========================================
    // DEFAULT CALENDAR DATE
    // ========================================

    if (
        allVisits.length >
        0 &&
        !(background && selectedAdminDate)
    ) {
        const today =
            getLocalDateString();
        const firstUpcoming =
            allVisits.find(

                visit =>

                    visit.visit_date >=
                    today

            );



        const startingVisit =
            firstUpcoming ||
            allVisits[
                allVisits.length - 1
            ];



        if (
            startingVisit
        ) {


            const firstDate =
                parseLocalDate(
                    startingVisit.visit_date
                );


            adminCalendarYear =
                firstDate.getFullYear();


            adminCalendarMonth =
                firstDate.getMonth();


            selectedAdminDate =
                startingVisit.visit_date;

        }

    }



    if (
        !selectedAdminDate
    ) {


        selectedAdminDate =
            getLocalDateString();

    }



    // ========================================
    // RENDER
    // ========================================

    await renderAdminProfile();

    // Don't wipe an open visit report while refreshing in the background.
    if (
        !background ||
        !activeVisitReportVisitId
    ) {
        renderAdminCalendar();
        renderAdminDayServices();
    }

    if (background && activeAdminScreen === "home") {
        renderAdminTodaySummary();
        renderAdminNeedsAttention();
        renderAdminBestVisitRoute();
        renderAdminFinancialSnapshot();
    }

    loading.style.display =
        "none";
    content.style.display =
        "block";

    // Save the fresh copy (with walks and visit pets) for the next fast start.
    saveAdminOfflineData();
}

// ========================================
// FAST START FROM THIS DEVICE'S SAVED COPY
// ========================================
//
// Android often closes the app in the background. Instead of a
// "Loading dashboard" wait on every return, show the last saved
// data right away, then refresh from the server in the background.
// ========================================

const ADMIN_FAST_START_KEY =
    "paws-in-stride-admin-fast-start";

const ADMIN_FAST_START_MAX_AGE_MS =
    7 * 24 * 60 * 60 * 1000;

async function fastStartAdminFromCache() {
    // Let the rest of admin.js finish loading first.
    await null;
    try {
        const snapshot =
            JSON.parse(localStorage.getItem(ADMIN_FAST_START_KEY) || "null");
        const saved =
            JSON.parse(localStorage.getItem("paws-in-stride-admin-offline-data") || "null");

        if (
            !snapshot?.user_id ||
            !snapshot.profile ||
            !saved ||
            saved.owner_id !== snapshot.user_id ||
            !Array.isArray(saved.visits) ||
            Date.now() - Date.parse(saved.saved_at || 0) > ADMIN_FAST_START_MAX_AGE_MS
        ) {
            return false;
        }

        const role =
            String(snapshot.profile.role || "").trim().toLowerCase();
        if (role !== "admin" && role !== "employee") {
            return false;
        }

        // Read who is signed in straight from this phone, without
        // waiting on the internet to renew the login (it expires every
        // hour). The background refresh still checks it properly.
        let storedUser = null;
        try {
            const stored = JSON.parse(
                localStorage.getItem("sb-xyhndwopvlmnxjkthtkl-auth-token") || "null"
            );
            storedUser = stored?.user || stored?.currentSession?.user || null;
        } catch (error) {
            storedUser = null;
        }
        if (!storedUser?.id || storedUser.id !== snapshot.user_id) {
            return false;
        }
        const session = { user: storedUser };

        const content = document.getElementById("admin-content");
        const loading = document.getElementById("admin-loading");
        if (!content || !loading) return false;

        currentUser = session.user;
        currentProfile = snapshot.profile;
        currentHousehold = snapshot.household || null;
        window.PIS_STAFF_ROLE = role === "employee" ? "employee" : "admin";
        document.body.classList.toggle("pis-employee", role === "employee");

        const list = value => (Array.isArray(value) ? value : []);
        allProfiles = list(saved.profiles);
        allPets = list(saved.pets);
        allVisits = saved.visits;
        allHouseholds = list(saved.households);
        allPropertyAccess = list(saved.propertyAccess);
        allVisitReports = list(saved.visitReports);
        allVisitWalks = list(saved.visitWalks);
        allVisitPets = list(saved.visitPets);
        // Boarding stays as this phone last saw them, so nights that are
        // already done are drawn as done from the first moment.
        restoreAdminBoardingStays(snapshot.user_id);

        // Re-apply anything done on this phone that hasn't synced yet.
        for (const visit of allVisits) {
            const pendingCheckIn = loadPendingVisitCheckIn(visit.id);
            if (pendingCheckIn) {
                visit.status = "checked_in";
                visit.checked_in_at = pendingCheckIn.checked_in_at;
                visit.completed_at = null;
            }
            const pendingVisitFinish = loadPendingVisitFinish(visit.id);
            if (pendingVisitFinish) {
                visit.status = "completed";
                visit.completed_at = pendingVisitFinish.completed_at;
            }
            const localWalk = loadLocalVisitWalk(visit.id);
            if (
                localWalk &&
                (localWalk.status === "in_progress" || loadPendingWalkFinish(localWalk.id))
            ) {
                replaceAdminVisitWalk(localWalk);
            }
        }

        if (!selectedAdminDate) {
            const today = getLocalDateString();
            const firstUpcoming = allVisits.find(visit => visit.visit_date >= today);
            const startingVisit = firstUpcoming || allVisits[allVisits.length - 1];
            selectedAdminDate = startingVisit?.visit_date || today;
            const firstDate = parseLocalDate(selectedAdminDate);
            adminCalendarYear = firstDate.getFullYear();
            adminCalendarMonth = firstDate.getMonth();
        }

        void renderAdminProfile();
        renderAdminCalendar();
        renderAdminDayServices();

        loading.style.display = "none";
        content.style.display = "block";

        console.log("Admin dashboard shown instantly from saved data:", saved.saved_at);
        // The saved copy can be out of date: get today's visits right away.
        setTimeout(() => { void refreshAdminFocusDays(); }, 0);
        return true;
    } catch (error) {
        console.warn("Fast start skipped:", error);
        return false;
    }
}

// ========================================
// ADMIN BUSINESS DATA REALTIME
// ========================================

let adminBusinessRealtimeChannel = null;
let adminBusinessRefreshTimer = null;
let adminBusinessRefreshInFlight = false;
let adminBusinessRefreshQueued = false;
let adminLastCatchUpAt = 0;
let adminBusinessFallbackTimer = null;

// ========================================
// SCHEDULE REALTIME DATA REFRESH
// ========================================

function scheduleAdminBusinessDataRefresh() {
    window.PawsLiveSync?.queue('visits');
}

// ========================================
// KEEP THE SCHEDULE CURRENT
// ========================================
// When the app comes back on screen (for example from a notification
// that an employee finished a visit), today's visits are fetched first
// so the schedule is right within a moment, then everything else.
// ========================================

var adminFocusRefreshAt =
    0;

var adminFocusRefreshRunning =
    false;

var adminFocusRefreshAgain =
    false;

var adminRefreshWaitingForTyping =
    false;

function isAdminTypingNow() {

    const el =
        document.activeElement;

    if (
        !el ||
        el === document.body ||
        !el.matches?.(
            'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]'
        )
    ) {
        return false;
    }

    if (
        el.matches('[type="search"], [data-live-filter]') ||
        /search|filter/i.test(el.id || "")
    ) {
        return false;
    }

    return el.getClientRects().length > 0;

}

// Things done on this phone that haven't uploaded yet stay as you left them.
function reapplyAdminPendingVisitChanges() {

    for (const visit of allVisits) {

        const pendingCheckIn =
            loadPendingVisitCheckIn(visit.id);

        if (pendingCheckIn) {
            visit.status = "checked_in";
            visit.checked_in_at = pendingCheckIn.checked_in_at;
            visit.completed_at = null;
        }

        const pendingVisitFinish =
            loadPendingVisitFinish(visit.id);

        if (pendingVisitFinish) {
            visit.status = "completed";
            visit.checked_in_at = pendingVisitFinish.checked_in_at || visit.checked_in_at;
            visit.completed_at = pendingVisitFinish.completed_at;
        }

    }

}

async function refreshAdminFocusDays() {

    if (adminFocusRefreshRunning) {
        adminFocusRefreshAgain = true;
        return;
    }

    if (
        navigator.onLine === false ||
        typeof currentUser === "undefined" ||
        !currentUser?.id
    ) {
        return;
    }

    adminFocusRefreshRunning = true;
    adminFocusRefreshAt = Date.now();

    const visitsAskedAt = adminFocusRefreshAt;

    const userId =
        currentUser.id;

    try {

        const dates =
            [...new Set(
                [getLocalDateString(), selectedAdminDate]
                    .filter(Boolean)
                    .map(date => String(date).slice(0, 10))
            )];

        const visitResult =
            await withWalkNetworkTimeout(
                supabaseClient
                    .from("visits")
                    .select("*")
                    .in("visit_date", dates),
                15000
            );

        if (visitResult.error || currentUser?.id !== userId) {
            return;
        }

        const fresh =
            visitResult.data || [];

        const freshIds =
            new Set(fresh.map(visit => String(visit.id)));

        const walkResult =
            fresh.length
                ? await withWalkNetworkTimeout(
                    supabaseClient
                        .from("visit_walks")
                        .select("*")
                        .in("visit_id", fresh.map(visit => visit.id)),
                    15000
                )
                : { data: [], error: null };

        if (walkResult.error || currentUser?.id !== userId) {
            return;
        }

        // Those days' visits: take the server's copy
        // (except any changed on this phone since this refresh left).
        const visitsBeforeRefresh =
            new Map((allVisits || []).map(visit => [String(visit.id), visit]));

        allVisits =
            allVisits
                .filter(visit =>
                    !freshIds.has(String(visit.id)) &&
                    !dates.includes(String(visit.visit_date || "").slice(0, 10))
                )
                .concat(fresh)
                .sort((a, b) =>
                    String(a.visit_date || "").localeCompare(String(b.visit_date || ""))
                );

        keepAdminVisitsChangedSince(
            visitsBeforeRefresh,
            visitsAskedAt
        );

        reapplyAdminPendingVisitChanges();
        keepAdminSavedVisitsCurrent();

        // Their walks too, keeping any walk still on this phone.
        const onThisPhone = walk =>
            (activeWalkGpsTracker && String(activeWalkGpsTracker.walkId) === String(walk.id)) ||
            (typeof loadLocalVisitWalk === "function" && loadLocalVisitWalk(walk.visit_id)) ||
            (typeof loadPendingWalkFinish === "function" && loadPendingWalkFinish(walk.id));

        const kept =
            allVisitWalks.filter(onThisPhone);

        allVisitWalks =
            allVisitWalks
                .filter(walk => !freshIds.has(String(walk.visit_id)) && !onThisPhone(walk))
                .concat(
                    (walkResult.data || []).filter(walk =>
                        !kept.some(local => String(local.id) === String(walk.id))
                    )
                )
                .concat(kept);

        // Show it (but never rebuild an open visit report).
        if (!activeVisitReportVisitId && !isAdminTypingNow()) {
            if (activeAdminScreen === "schedule") {
                renderAdminCalendar();
            }
            renderAdminDayServices();
        }

        if (activeAdminScreen === "home") {
            renderAdminTodaySummary();
            renderAdminNeedsAttention();
            renderAdminBestVisitRoute();
            renderAdminFinancialSnapshot();
        }

    startAdminVisitLiveUpdates();

    } catch (error) {

        console.warn("Quick schedule refresh:", error);

    } finally {

        adminFocusRefreshRunning = false;

        if (adminFocusRefreshAgain) {
            adminFocusRefreshAgain = false;
            setTimeout(() => { void refreshAdminFocusDays(); }, 200);
        }

    }

}

// Something may have changed: refresh now (today's visits first),
// then let the live updates refresh everything else.
function refreshAdminNow() {

    if (
        document.hidden ||
        typeof currentUser === "undefined" ||
        !currentUser?.id
    ) {
        return;
    }

    if (Date.now() - adminFocusRefreshAt > 1500) {
        void refreshAdminFocusDays();
    }

    window.PawsLiveSync?.queue?.("*");

}

// Live: when anyone checks in, finishes or changes a visit, today's
// visits are fetched right away, so it changes in front of you.
var adminVisitLiveChannel =
    null;

var adminVisitLiveTimer =
    null;

function startAdminVisitLiveUpdates() {

    if (
        adminVisitLiveChannel ||
        typeof currentUser === "undefined" ||
        !currentUser?.id ||
        typeof supabaseClient?.channel !== "function"
    ) {
        return;
    }

    try {

        adminVisitLiveChannel =
            supabaseClient
                .channel(`admin-visits-live-${currentUser.id}`)
                .on(
                    "postgres_changes",
                    { event: "*", schema: "public", table: "visits" },
                    () => {
                        clearTimeout(adminVisitLiveTimer);
                        adminVisitLiveTimer = setTimeout(() => {
                            if (document.hidden) {
                                return;
                            }
                            if (isAdminTypingNow()) {
                                adminRefreshWaitingForTyping = true;
                                return;
                            }
                            void refreshAdminFocusDays();
                        }, 300);
                    }
                )
                .subscribe();

    } catch (error) {

        adminVisitLiveChannel = null;
        console.warn("Live visit updates:", error);

    }

}

setInterval(
    startAdminVisitLiveUpdates,
    5000
);

// Back on screen (switching back to the app, or opening a notification).
document.addEventListener(
    "visibilitychange",
    () => {
        if (!document.hidden) {
            refreshAdminNow();
        }
    }
);

window.addEventListener(
    "pageshow",
    () => refreshAdminNow()
);

// A notification arrived or was tapped while the app was open.
try {

    const pushPlugin =
        window.Capacitor?.isNativePlatform?.()
            ? window.Capacitor.Plugins?.PushNotifications
            : null;

    if (pushPlugin?.addListener) {
        pushPlugin.addListener(
            "pushNotificationReceived",
            () => refreshAdminNow()
        );
        pushPlugin.addListener(
            "pushNotificationActionPerformed",
            () => refreshAdminNow()
        );
    }

} catch (error) {

    console.warn("Notification refresh not available:", error);

}

// Finished typing: catch up on anything that was held back.
document.addEventListener(
    "focusout",
    () => {
        if (!adminRefreshWaitingForTyping) {
            return;
        }
        adminRefreshWaitingForTyping = false;
        setTimeout(() => {
            if (!isAdminTypingNow()) {
                refreshAdminNow();
            }
        }, 400);
    }
);

async function refreshAdminBusinessData() {
    if (!navigator.onLine || document.hidden || !currentUser?.id) {
        return;
    }

    // Wait only while you're typing or picking something (a focused
    // field). A picker that's just showing on the visit screen, like
    // "Assigned to", no longer stops updates. Refreshes when you're done.
    if (isAdminTypingNow()) {
        adminRefreshWaitingForTyping = true;
        return;
    }

    if (adminBusinessRefreshInFlight) {
        adminBusinessRefreshQueued = true;
        return;
    }

    adminBusinessRefreshInFlight = true;
    const userId = currentUser.id;

    try {
        const { data: authData, error: authError } =
            await supabaseClient.auth.getSession();

        if (authError) throw authError;

        if (authData?.session?.user?.id !== userId) {
            return;
        }

        // Today's (and the day you're looking at) visits first, so the
        // screen is right in a moment; then everything else.
        if (Date.now() - adminFocusRefreshAt > 1500) {
            await refreshAdminFocusDays();
        }

        const results = await Promise.all([
            supabaseClient.from("profiles").select(
                "id, full_name, email, phone, role, profile_photo_path, pricing_tier, legacy_discount_active, legacy_discount_percent"
            ),

            supabaseClient.from("pets").select(
                "id, client_id, name, breed, gender, birthday, feeding_notes, care_notes, photo_path"
            ),

            supabaseClient.from("visits")
                .select("*")
                .order("visit_date", { ascending: true }),

            supabaseClient.from("households").select(
                "client_id, street_address, address_line_2, city, state, zip_code, preferred_contact_method, emergency_contact_name, emergency_contact_phone, home_notes"
            ),

            supabaseClient.from("property_access").select(
                "client_id, gate_code, door_code, key_instructions, alarm_instructions, parking_instructions, other_access_notes"
            ),

            supabaseClient.from("visit_pets").select(
                "visit_id, pet_id, is_primary, additional_pet_fee"
            ),

            supabaseClient.from("visit_reports").select(
                "id, visit_id, created_by, notes, fed, fresh_water, pee, poop, created_at, updated_at, published_at"
            )
        ]);

        const failed = results.find(result => result.error);

        if (failed) throw failed.error;

        if (currentUser?.id !== userId) return;

        [
            allProfiles,
            allPets,
            allVisits,
            allHouseholds,
            allPropertyAccess,
            allVisitPets,
            allVisitReports
        ] = results.map(result => result.data || []);

        reapplyAdminPendingVisitChanges();

        const walkResult = await supabaseClient.from('visit_walks').select('*');
        if (walkResult.error) throw walkResult.error;
        if (currentUser?.id !== userId) return;
        const preserved = allVisitWalks.filter(walk =>
            (activeWalkGpsTracker && String(activeWalkGpsTracker.walkId) === String(walk.id)) ||
            (typeof loadLocalVisitWalk === 'function' && loadLocalVisitWalk(walk.visit_id)) ||
            (typeof loadPendingWalkFinish === 'function' && loadPendingWalkFinish(walk.id)));
        allVisitWalks = (walkResult.data || []).filter(walk =>
            !preserved.some(local => String(local.id) === String(walk.id)));
        allVisitWalks.push(...preserved);

        // Update the saved copy without replacing local walk data.
        try {
            const key = "paws-in-stride-admin-offline-data";

            const saved = JSON.parse(
                localStorage.getItem(key) || "null"
            );

            if (saved?.owner_id === userId) {
                Object.assign(saved, {
                    profiles: allProfiles,
                    pets: allPets,
                    visits: allVisits,
                    households: allHouseholds,
                    propertyAccess: allPropertyAccess,
                    visitPets: allVisitPets,
                    visitReports: allVisitReports,
                    saved_at: new Date().toISOString()
                });

                localStorage.setItem(key, JSON.stringify(saved));
            }
        } catch (error) {
            console.warn("Admin cache refresh failed:", error);
        }

        // Rebuilding the day list also rebuilds the visit popup.
        // Keep an open report intact so typed notes/photos survive.
        if (isAdminTypingNow()) {
            adminRefreshWaitingForTyping = true;
        }

        if (!activeVisitReportVisitId && !isAdminTypingNow()) {
            if (activeAdminScreen === "schedule") {
                renderAdminCalendar();
            }

            renderAdminDayServices();
        }

        if (activeAdminScreen === "clients" && !window.PawsLiveSync?.deferForms(null, 'profiles')) {
            setupAdminClientDirectory();
        }

        if (activeAdminScreen === "home") {
            renderAdminTodaySummary();
            renderAdminNeedsAttention();
            renderAdminBestVisitRoute();
            renderAdminFinancialSnapshot();
        }
    } catch (error) {
        console.error("Admin live refresh failed:", error);
        throw error;
    } finally {
        adminBusinessRefreshInFlight = false;

        if (adminBusinessRefreshQueued) {
            adminBusinessRefreshQueued = false;
            scheduleAdminBusinessDataRefresh();
        }
    }
}

// ========================================
// START / RESUME ADMIN LIVE DATA
// ========================================

function catchUpAdminBusinessData() {
    window.PawsLiveSync?.queue('*');
}

function setupAdminBusinessRealtime() {
    window.PawsLiveSync?.queue('*');
}


// ========================================
// ADMIN PROFILE
// ========================================

async function renderAdminProfile() {


    if (
        !currentProfile
    ) {

        return;

    }



    const name =
        currentProfile.full_name ||
        "Admin";


    const email =
        currentProfile.email ||
        currentUser?.email ||
        "Email not available";


    const phone =
        currentProfile.phone ||
        "Phone not added";



    document.getElementById(
        "admin-display-name"
    ).textContent =
        name;



    document.getElementById(
        "admin-display-email"
    ).textContent =
        email;



    document.getElementById(
        "admin-display-phone"
    ).textContent =
        phone;



    const initials =
        getInitials(
            name
        );



    const initialsElement =
        document.getElementById(
            "admin-profile-initials"
        );



    const image =
        document.getElementById(
            "admin-profile-image"
        );



    initialsElement.textContent =
        initials;


    initialsElement.style.display =
        "flex";


    image.style.display =
        "none";



    if (
        currentProfile.profile_photo_path
    ) {


        const photoUrl =
            await getAdminProfilePhotoUrl(
                currentProfile.profile_photo_path
            );



        if (
            photoUrl
        ) {


            image.src =
                photoUrl;


            image.style.display =
                "block";


            initialsElement.style.display =
                "none";

        }

    }



    renderAdminAddress();


    renderAdminEmergencyContact();

}



// ========================================
// ADDRESS
// ========================================

function renderAdminAddress() {


    const container =
        document.getElementById(
            "admin-display-address"
        );


    const household =
        currentHousehold ||
        {};


    const lines =
        [];



    if (
        household.street_address
    ) {


        lines.push(
            household.street_address
        );

    }



    if (
        household.address_line_2
    ) {


        lines.push(
            household.address_line_2
        );

    }



    const cityState =
        [

            household.city,
            household.state

        ]
            .filter(Boolean)
            .join(", ");



    const cityStateZip =
        `${cityState}${

            household.zip_code

                ? ` ${household.zip_code}`

                : ""

        }`
            .trim();



    if (
        cityStateZip
    ) {


        lines.push(
            cityStateZip
        );

    }



    if (
        lines.length ===
        0
    ) {


        container.textContent =
            "Not added";


        return;

    }



    container.innerHTML =
        lines
            .map(

                line =>
                    escapeHtml(
                        line
                    )

            )
            .join("<br>");

}



// ========================================
// EMERGENCY CONTACT
// ========================================

function renderAdminEmergencyContact() {


    const container =
        document.getElementById(
            "admin-display-emergency"
        );



    const name =
        currentHousehold
            ?.emergency_contact_name;



    const phone =
        currentHousehold
            ?.emergency_contact_phone;



    if (
        !name &&
        !phone
    ) {


        container.textContent =
            "Not added";


        return;

    }



    const lines =
        [];



    if (
        name
    ) {


        lines.push(
            `<strong>${escapeHtml(name)}</strong>`
        );

    }



    if (
        phone
    ) {


        lines.push(
            escapeHtml(
                phone
            )
        );

    }



    container.innerHTML =
        lines.join("<br>");

}



// ========================================
// PROFILE PHOTO URL
// ========================================

async function getAdminProfilePhotoUrl(
    photoPath
) {


    if (
        !photoPath
    ) {

        return null;

    }



    if (
        adminProfilePhotoUrlCache.has(
            photoPath
        )
    ) {


        return adminProfilePhotoUrlCache.get(
            photoPath
        );

    }



    const {

        data,
        error

    } =
        await supabaseClient
            .storage
            .from(
                PROFILE_PHOTO_BUCKET
            )
            .createSignedUrl(
                photoPath,
                3600
            );



    if (
        error ||
        !data?.signedUrl
    ) {


        console.error(
            "Admin profile photo URL error:",
            error
        );


        return null;

    }



    adminProfilePhotoUrlCache.set(
        photoPath,
        data.signedUrl
    );



    return data.signedUrl;

}



// ========================================
// OPEN PROFILE FORM
// ========================================

document.getElementById(
    "admin-edit-profile-button"
)?.addEventListener(

    "click",

    openAdminProfileForm

);



document.getElementById(
    "admin-close-profile-form-button"
)?.addEventListener(

    "click",

    closeAdminProfileForm

);



document.getElementById(
    "admin-cancel-profile-button"
)?.addEventListener(

    "click",

    closeAdminProfileForm

);



async function openAdminProfileForm() {


    pendingAdminPhotoFile =
        null;


    clearAdminPhotoPreviewUrl();



    const profile =
        currentProfile ||
        {};


    const household =
        currentHousehold ||
        {};



    document.getElementById(
        "admin-full-name"
    ).value =
        profile.full_name ||
        "";



    document.getElementById(
        "admin-phone"
    ).value =
        profile.phone ||
        "";



    document.getElementById(
        "admin-email"
    ).value =
        profile.email ||
        currentUser?.email ||
        "";



    document.getElementById(
        "admin-street-address"
    ).value =
        household.street_address ||
        "";



    document.getElementById(
        "admin-address-line-2"
    ).value =
        household.address_line_2 ||
        "";



    document.getElementById(
        "admin-city"
    ).value =
        household.city ||
        "";



    document.getElementById(
        "admin-state"
    ).value =
        household.state ||
        "";



    document.getElementById(
        "admin-zip"
    ).value =
        household.zip_code ||
        "";



    document.getElementById(
        "admin-emergency-name"
    ).value =
        household.emergency_contact_name ||
        "";



    document.getElementById(
        "admin-emergency-phone"
    ).value =
        household.emergency_contact_phone ||
        "";



    document.getElementById(
        "admin-profile-message"
    ).textContent =
        "";



    document.getElementById(
        "admin-photo-input"
    ).value =
        "";



    await setAdminPhotoPreview();



    document.getElementById(
        "admin-profile-form-panel"
    ).style.display =
        "block";

}



// ========================================
// CLOSE PROFILE FORM
// ========================================

function closeAdminProfileForm() {
    // Leave nothing behind: no red boxes for next time, and no old message for another screen to show.
    const profileFormToTidy = document.getElementById("admin-profile-form");
    if (profileFormToTidy) window.PisFormErrors?.clearAll?.(profileFormToTidy);
    const profileMessageToTidy = document.getElementById("admin-profile-message");
    if (profileMessageToTidy) profileMessageToTidy.textContent = "";


    pendingAdminPhotoFile =
        null;


    clearAdminPhotoPreviewUrl();



    const fileInput =
        document.getElementById(
            "admin-photo-input"
        );



    if (
        fileInput
    ) {


        fileInput.value =
            "";

    }



    document.getElementById(
        "admin-profile-form-panel"
    ).style.display =
        "none";

}



// ========================================
// PHOTO PREVIEW
// ========================================

async function setAdminPhotoPreview() {


    const preview =
        document.getElementById(
            "admin-photo-preview"
        );


    const initials =
        document.getElementById(
            "admin-photo-preview-initials"
        );



    initials.textContent =
        getInitials(
            currentProfile?.full_name ||
            "Admin"
        );


    initials.style.display =
        "flex";


    preview.style.display =
        "none";



    if (
        currentProfile?.profile_photo_path
    ) {


        const url =
            await getAdminProfilePhotoUrl(
                currentProfile.profile_photo_path
            );



        if (
            url
        ) {


            preview.src =
                url;


            preview.style.display =
                "block";


            initials.style.display =
                "none";

        }

    }

}



// ========================================
// PHOTO INPUT
// ========================================

document.getElementById(
    "admin-photo-input"
)?.addEventListener(

    "change",

    async event => {


        const file =
            event.target.files[0];


        const message =
            document.getElementById(
                "admin-profile-message"
            );



        message.textContent =
            "";



        if (
            !file
        ) {


            pendingAdminPhotoFile =
                null;


            return;

        }



        if (
            !ALLOWED_PHOTO_TYPES.includes(
                file.type
            )
        ) {


            event.target.value = "";
            pendingAdminPhotoFile = null;
            message.textContent = "Please choose a JPG, PNG, or WebP image.";
            window.PisFormErrors?.fromPageMessage(event.target);
            return;

        }



        if (
            file.size >
            MAX_PHOTO_ORIGINAL_SIZE
        ) {


            event.target.value = "";
            pendingAdminPhotoFile = null;
            message.textContent = "That photo is too large to open here. Choose a different one.";
            window.PisFormErrors?.fromPageMessage(event.target);
            return;

        }



                // Drag and zoom inside a circle first (photo-cover.js); Cancel keeps the old photo.
        let cropped = file;
        try {
            cropped = window.PisCover?.cropFile ? await window.PisCover.cropFile(file, { title: "Adjust Your Photo" }) : file;
        } catch (error) {
            cropped = file;
            console.warn("Photo crop:", error?.message || error);
        }
        if (!cropped) {
            event.target.value = "";
            return;
        }
        // Normally this is a small square by now. If the photo could not be shrunk at all, a big one stops here.
        if (cropped.size > MAX_PHOTO_SIZE) {
            event.target.value = "";
            message.textContent = "We couldn't shrink that photo. Choose a different one.";
            window.PisFormErrors?.fromPageMessage(event.target);
            return;
        }

        pendingAdminPhotoFile =
            cropped;


        clearAdminPhotoPreviewUrl();



        adminPhotoPreviewObjectUrl =
            URL.createObjectURL(
                cropped
            );



        const preview =
            document.getElementById(
                "admin-photo-preview"
            );



        preview.src =
            adminPhotoPreviewObjectUrl;


        preview.style.display =
            "block";



        document.getElementById(
            "admin-photo-preview-initials"
        ).style.display =
            "none";

    }

);



// ========================================
// SAVE PROFILE
// ========================================

document.getElementById(
    "admin-profile-form"
)?.addEventListener(

    "submit",

    async event => {


        event.preventDefault();



        const message =
            document.getElementById(
                "admin-profile-message"
            );


        const saveButton =
            document.getElementById(
                "admin-save-profile-button"
            );


        const fullName =
            document.getElementById(
                "admin-full-name"
            )
                .value
                .trim();



        if (
            !fullName
        ) {
            message.textContent = "Please enter your full name.";
            window.PisFormErrors?.fromPageMessage(document.getElementById("admin-full-name"));
            return;
        }

        // Phone numbers: blank is fine, but if one is typed it needs all 10 digits
        for (const [id, text] of [
            ["admin-phone", "Enter a 10-digit phone number, or leave it blank."],
            ["admin-emergency-phone", "Enter a 10-digit phone number for your emergency contact, or leave it blank."]
        ]) {
            const phoneBox = document.getElementById(id);
            const digits = String(phoneBox?.value || "").replace(/\D/g, "");
            if (phoneBox && digits && digits.length !== 10) {
                message.textContent = text;
                window.PisFormErrors?.fromPageMessage(phoneBox);
                return;
            }
        }
        // ZIP code: blank is fine too, but "75" or letters would break the route's starting point
        const zipBox = document.getElementById("admin-zip");
        const zipText = String(zipBox?.value || "").trim();
        if (zipBox && zipText && !/^\d{5}(-\d{4})?$/.test(zipText)) {
            message.textContent = "Enter a 5-digit ZIP code, or leave it blank.";
            const note = window.PisFormErrors?.fromPageMessage(zipBox);
            // ZIP shares its row with State: the message goes under the pair, not squeezed under one
            const cell = zipBox.closest(".household-form-field");
            if (note && cell?.parentElement?.classList.contains("household-form-grid")) cell.insertAdjacentElement("afterend", note);
            return;
        }



        message.textContent =
            "";


        saveButton.disabled =
            true;


        saveButton.textContent =
            "Saving...";



        try {


            // ========================================
            // PROFILE
            // ========================================

            const {

                error: profileUpdateError

            } =
                await supabaseClient
                    .from("profiles")
                    .update({

                        full_name:
                            fullName,

                        phone:
                            valueOrNull(
                                "admin-phone"
                            )

                    })
                    .eq(
                        "id",
                        currentUser.id
                    );



            if (
                profileUpdateError
            ) {


                throw profileUpdateError;

            }



            // ========================================
            // HOUSEHOLD
            // ========================================

            const householdPayload = {


                client_id:
                    currentUser.id,


                street_address:
                    valueOrNull(
                        "admin-street-address"
                    ),


                address_line_2:
                    valueOrNull(
                        "admin-address-line-2"
                    ),


                city:
                    valueOrNull(
                        "admin-city"
                    ),


                state:
                    valueOrNull(
                        "admin-state"
                    ),


                zip_code:
                    valueOrNull(
                        "admin-zip"
                    ),


                emergency_contact_name:
                    valueOrNull(
                        "admin-emergency-name"
                    ),


                emergency_contact_phone:
                    valueOrNull(
                        "admin-emergency-phone"
                    ),


                updated_at:
                    new Date()
                        .toISOString()

            };



            const {

                error: householdSaveError

            } =
                await supabaseClient
                    .from("households")
                    .upsert(

                        householdPayload,

                        {
                            onConflict:
                                "client_id"
                        }

                    );



            if (
                householdSaveError
            ) {


                throw householdSaveError;

            }



            // ========================================
            // PROFILE PHOTO
            // ========================================

            if (
                pendingAdminPhotoFile
            ) {


                const oldPhotoPath =
                    currentProfile
                        ?.profile_photo_path ||
                    null;



                const newPhotoPath =
                    await uploadAdminPhoto(
                        pendingAdminPhotoFile
                    );



                const {

                    error: photoUpdateError

                } =
                    await supabaseClient
                        .from("profiles")
                        .update({

                            profile_photo_path:
                                newPhotoPath

                        })
                        .eq(
                            "id",
                            currentUser.id
                        );



                if (
                    photoUpdateError
                ) {


                    await supabaseClient
                        .storage
                        .from(
                            PROFILE_PHOTO_BUCKET
                        )
                        .remove([
                            newPhotoPath
                        ]);


                    throw photoUpdateError;

                }



                if (
                    oldPhotoPath &&
                    oldPhotoPath !==
                    newPhotoPath
                ) {


                    const {

                        error: cleanupError

                    } =
                        await supabaseClient
                            .storage
                            .from(
                                PROFILE_PHOTO_BUCKET
                            )
                            .remove([
                                oldPhotoPath
                            ]);



                    if (
                        cleanupError
                    ) {


                        console.warn(
                            "Old profile photo cleanup failed:",
                            cleanupError
                        );

                    }

                }

            }



            await refreshAdminProfile();



            closeAdminProfileForm();



        } catch (
            error
        ) {


            console.error(
                "Admin profile save error:",
                error
            );


            message.textContent =
                "We couldn't save your profile.";



        } finally {


            saveButton.disabled =
                false;


            saveButton.textContent =
                "Save Profile";

        }

    }

);



// ========================================
// UPLOAD ADMIN PHOTO
// ========================================

async function uploadAdminPhoto(
    file
) {


    const extension =
        getFileExtensionForMime(
            file.type
        );



    const filePath =
        `${currentUser.id}/${crypto.randomUUID()}.${extension}`;



    const {

        error

    } =
        await supabaseClient
            .storage
            .from(
                PROFILE_PHOTO_BUCKET
            )
            .upload(

                filePath,

                file,

                {

                    cacheControl:
                        "3600",

                    upsert:
                        false,

                    contentType:
                        file.type

                }

            );



    if (
        error
    ) {


        throw error;

    }



    return filePath;

}



// ========================================
// REFRESH PROFILE
// ========================================

async function refreshAdminProfile() {


    const [

        profileResult,
        householdResult

    ] =
        await Promise.all([


            supabaseClient
                .from("profiles")
                .select("*")
                .eq(
                    "id",
                    currentUser.id
                )
                .single(),


            supabaseClient
                .from("households")
                .select("*")
                .eq(
                    "client_id",
                    currentUser.id
                )
                .maybeSingle()


        ]);



    if (
        profileResult.error
    ) {


        throw profileResult.error;

    }



    if (
        householdResult.error
    ) {


        throw householdResult.error;

    }



    currentProfile =
        profileResult.data;


    currentHousehold =
        householdResult.data ||
        null;



    adminProfilePhotoUrlCache.clear();



    await renderAdminProfile();

}



// ========================================
// CALENDAR NAVIGATION
// ========================================

document.getElementById(
    "admin-calendar-prev"
)?.addEventListener(

    "click",

    () => {


        adminCalendarMonth--;



        if (
            adminCalendarMonth <
            0
        ) {


            adminCalendarMonth =
                11;


            adminCalendarYear--;

        }



        selectedAdminDate =
            null;


        renderAdminCalendar();


        renderAdminDayServices();

    }

);



document.getElementById(
    "admin-calendar-next"
)?.addEventListener(

    "click",

    () => {


        adminCalendarMonth++;



        if (
            adminCalendarMonth >
            11
        ) {


            adminCalendarMonth =
                0;


            adminCalendarYear++;

        }



        selectedAdminDate =
            null;


        renderAdminCalendar();


        renderAdminDayServices();

    }

);

// ========================================
// RENDER ADMIN CALENDAR
// ========================================

// Boarding stays have their own lifecycle. Nightly visit records remain
// untouched so billing and cancellation history keep their original values.
const adminBoardingState = {
    stays: [],
    loaded: false,
    error: null,
    request: null,
    visitsReference: null,
    loadedAt: 0
};

// The phone keeps the boarding stays it last loaded, next to its saved copy of
// the visits. On the next start the calendar is drawn from them right away, so
// nights that are already done show as done from the first moment instead of
// turning from blue to green when the server answers. It is only a starting
// picture: the stays are loaded fresh straight after, and every boarding
// action re-reads the stay before it changes anything.
const ADMIN_BOARDING_SAVED_KEY = "paws-in-stride-admin-boarding-stays";
let adminBoardingSavedJson = "";
let adminBoardingSavedAt = 0;

function saveAdminBoardingStays() {
    try {
        if (!currentUser?.id) return;
        const stays = JSON.stringify(adminBoardingState.stays);
        // Live updates reload the stays every few seconds during a walk:
        // only write when something changed, or the copy is getting old.
        if (stays === adminBoardingSavedJson &&
            Date.now() - adminBoardingSavedAt < 60 * 60 * 1000) return;
        localStorage.setItem(ADMIN_BOARDING_SAVED_KEY, JSON.stringify({
            owner_id: currentUser.id,
            saved_at: new Date().toISOString(),
            stays: adminBoardingState.stays
        }));
        adminBoardingSavedJson = stays;
        adminBoardingSavedAt = Date.now();
    } catch (error) {
        console.warn("Boarding stays not saved for the next start:", error);
    }
}

function restoreAdminBoardingStays(ownerId) {
    // Never replaces stays that already came from the server.
    if (adminBoardingState.loaded || adminBoardingState.request) return false;
    try {
        const saved = JSON.parse(localStorage.getItem(ADMIN_BOARDING_SAVED_KEY) || "null");
        if (!ownerId || saved?.owner_id !== ownerId || !Array.isArray(saved.stays) ||
            !(Date.now() - Date.parse(saved.saved_at || 0) <= ADMIN_FAST_START_MAX_AGE_MS)) {
            return false;
        }
        adminBoardingState.stays = saved.stays;
        adminBoardingState.loaded = true;
        adminBoardingState.error = null;
        return true;
    } catch (error) {
        console.warn("Saved boarding stays could not be read:", error);
        return false;
    }
}

function isAdminBoardingService(visit) {
    return ["dog boarding", "dog_boarding"].includes(
        String(visit?.service_type || "").trim().toLowerCase()
    );
}

function adminBoardingToday() {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Chicago",
        year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function addAdminBoardingDay(date, days = 1) {
    const value = new Date(`${date}T12:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
}

function formatAdminBoardingDate(date) {
    return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
        timeZone: "UTC", month: "short", day: "numeric", year: "numeric"
    });
}

function formatAdminBoardingTimestamp(value) {
    return new Date(value).toLocaleString("en-US", {
        timeZone: "America/Chicago", month: "short", day: "numeric",
        hour: "numeric", minute: "2-digit"
    });
}

function getAdminBoardingReservation(visit) {
    if (!visit.booking_group_id) {
        return { issue: "This boarding booking needs a booking group before it can be started." };
    }

    const stay = adminBoardingState.stays.find(
        item => item.booking_group_id === visit.booking_group_id
    );

    if (stay?.started_at) {
        return { ...stay, issue: "" };
    }

    const group = allVisits.filter(
        item => item.booking_group_id === visit.booking_group_id
    );

    if (group.some(item => !isAdminBoardingService(item) ||
        item.client_id !== visit.client_id ||
        (item.checkout_id || null) !== (visit.checkout_id || null))) {
        return { issue: "This boarding booking has conflicting records and needs review." };
    }

    const nights = group.filter(
        item => String(item.status || "").toLowerCase() !== "cancelled"
    ).sort((a, b) => String(a.visit_date).localeCompare(String(b.visit_date)));

    if (!nights.length) {
        return { ...(stay || {}), status: "cancelled", issue: "" };
    }

    if (group.some(item => item.checked_in_at || item.completed_at ||
        ["checked_in", "in_progress", "completed"].includes(
            String(item.status || "").toLowerCase()
        ))) {
        return { issue: "This booking used the old boarding check-in flow. Review it before converting it to a stay." };
    }

    const dates = nights.map(item => item.visit_date);
    if (dates.some((date, index) => index > 0 && date !== addAdminBoardingDay(dates[index - 1]))) {
        return { issue: "This boarding booking has duplicate or missing nights. Review its dates before starting it." };
    }

    return {
        ...(stay || {}),
        client_id: visit.client_id,
        booking_group_id: visit.booking_group_id,
        primary_visit_id: nights[0].id,
        dropoff_date: dates[0],
        pickup_date: addAdminBoardingDay(dates[dates.length - 1]),
        pickup_window: nights[nights.length - 1].time_window,
        status: "scheduled",
        issue: nights.some(item => String(item.payment_status || "").toLowerCase() !== "paid")
            ? "All boarding nights must be paid before the stay can start."
            : ""
    };
}

async function loadAdminBoardingStays(force = false) {
    if (adminBoardingState.request) {
        await adminBoardingState.request;
        if (force) return loadAdminBoardingStays(true);
        return;
    }

    if (!navigator.onLine) return;
    if (!force && adminBoardingState.visitsReference === allVisits &&
        Date.now() - adminBoardingState.loadedAt < 30000) return;

    const visitsReference = allVisits;
    adminBoardingState.error = null;
    adminBoardingState.request = (async () => {
        try {
            const { data, error } = await supabaseClient
                .from("boarding_stays").select("*");
            if (error) throw error;
            adminBoardingState.stays = data || [];
            adminBoardingState.loaded = true;
            saveAdminBoardingStays();
        } catch (error) {
            // What was last known stays on screen (an earlier load, or this
            // phone's saved copy): a refresh that fails must not turn finished
            // nights back to "not done". The error still locks the boarding
            // buttons and offers "Try Again". Nothing known yet stays "not loaded".
            adminBoardingState.error = error;
            console.error("Boarding stays could not be loaded:", error);
        } finally {
            adminBoardingState.visitsReference = visitsReference;
            adminBoardingState.loadedAt = Date.now();
        }
    })();

    try {
        await adminBoardingState.request;
    } finally {
        adminBoardingState.request = null;
        if (!window.PawsLiveSync?.deferForms(null, 'boarding_stays') && !activeVisitReportVisitId) {
            renderAdminCalendar(false);
            renderAdminDayServices();
        }
    }
}

function getAdminCalendarEntries() {
    const entries = [...allVisits];
    const seenGroups = new Set();

    for (const visit of allVisits) {
        if (!isAdminBoardingService(visit) || !visit.booking_group_id ||
            seenGroups.has(visit.booking_group_id)) continue;
        seenGroups.add(visit.booking_group_id);
        const stay = getAdminBoardingReservation(visit);
        if (stay.issue || !stay.pickup_date || stay.status === "cancelled") continue;

        const primary = allVisits.find(
            item => Number(item.id) === Number(stay.primary_visit_id)
        ) || visit;

        // Display-only pickup entry. Never insert this into allVisits or the DB.
        entries.push({
            ...primary,
            visit_date: stay.pickup_date,
            time_window: stay.pickup_window || "Pickup",
            boarding_pickup_display_only: true
        });
    }

    return entries;
}

// During a stay, each night is done once the next day starts (Sunday's night is
// done on Monday). The pickup day stays open until End Boarding.
function isAdminBoardingNightDone(visit, stay) {
    return Boolean(stay) && stay.status === "active" && !visit.boarding_pickup_display_only &&
        String(visit.status || "").toLowerCase() !== "cancelled" &&
        String(visit.visit_date || "") < adminBoardingToday();
}

function isAdminCalendarEntryCompleted(visit) {
    if (isAdminBoardingService(visit)) {
        if (!adminBoardingState.loaded) return false;
        const stay = getAdminBoardingReservation(visit);
        return stay.status === "completed" || isAdminBoardingNightDone(visit, stay);
    }
    return String(visit.status || "").trim().toLowerCase() === "completed" ||
        Boolean(visit.completed_at);
}

function renderAdminCalendar(refreshBoarding = true) {
    const grid = document.getElementById("admin-calendar-grid");
    const label = document.getElementById("admin-calendar-month-label");
    if (!grid || !label) return;

    if (refreshBoarding && allVisits.some(isAdminBoardingService)) {
        void loadAdminBoardingStays();
    }

    label.textContent = new Date(adminCalendarYear, adminCalendarMonth, 1)
        .toLocaleDateString("en-US", { month: "long", year: "numeric" });

    const monthPrefix = `${adminCalendarYear}-${String(adminCalendarMonth + 1).padStart(2, "0")}-`;
    const entries = getAdminCalendarEntries().filter(
        visit => String(visit.status || "").trim().toLowerCase() !== "cancelled"
    );
    const monthCount = document.getElementById("admin-month-service-count");
    if (monthCount) monthCount.textContent = entries.filter(
        visit => String(visit.visit_date).startsWith(monthPrefix)
    ).length;

    grid.innerHTML = "";
    const blanks = new Date(adminCalendarYear, adminCalendarMonth, 1).getDay();
    for (let index = 0; index < blanks; index++) {
        const blank = document.createElement("div");
        blank.className = "upcoming-calendar-empty";
        grid.appendChild(blank);
    }

    const days = new Date(adminCalendarYear, adminCalendarMonth + 1, 0).getDate();
    const today = getLocalDateString();
    for (let day = 1; day <= days; day++) {
        const date = makeDateString(adminCalendarYear, adminCalendarMonth, day);
        const visitsForDate = entries.filter(visit => visit.visit_date === date);
        const serviceCount = visitsForDate.length;
        const completedDate = date <= today && serviceCount > 0 &&
            visitsForDate.every(isAdminCalendarEntryCompleted);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "upcoming-calendar-day admin-calendar-day";
        if (serviceCount > 0) button.classList.add("upcoming-calendar-booked");
        if (completedDate) button.classList.add("upcoming-calendar-completed");
        if (date === today) button.classList.add("upcoming-calendar-today");
        if (date === selectedAdminDate) button.classList.add("upcoming-calendar-selected");
        button.innerHTML = `
            <span class="upcoming-day-number">${day}</span>
            ${serviceCount > 0 ? `
                <span class="upcoming-service-count ${completedDate ? "upcoming-service-count-completed" : ""}">
                    ${serviceCount}
                </span>` : ""}
        `;
        button.addEventListener("click", () => {
            selectedAdminDate = date;
            renderAdminCalendar();
            renderAdminDayServices();
        });
        grid.appendChild(button);
    }
}

// ========================================
// BOARDING CALENDAR CARD
// ========================================

function buildAdminBoardingCard(visit) {
    const stay = getAdminBoardingReservation(visit);
    const client = allProfiles.find(item => item.id === visit.client_id);
    const pets = getAdminPetsForVisit(visit);
    const cancelled = !visit.boarding_pickup_display_only &&
        String(visit.status || "").toLowerCase() === "cancelled";
    const pickup = Boolean(visit.boarding_pickup_display_only);
    const today = adminBoardingToday();
    // Stays already loaded stay usable during a background refresh (live
    // updates during a walk reload them every few seconds); every boarding
    // action re-reads the stay before it changes anything.
    const ready = adminBoardingState.loaded && !adminBoardingState.error && navigator.onLine;

    let status = cancelled ? "Cancelled night" : {
        active: "Boarding with us",
        completed: "Boarding complete",
        cancelled: "Cancelled",
        scheduled: "Scheduled"
    }[stay.status] || "Needs review";
        const nightDone = !cancelled && adminBoardingState.loaded && isAdminBoardingNightDone(visit, stay);
    if (nightDone) status = "Night complete";
    if (!cancelled && !adminBoardingState.loaded && !stay.issue) {
        status = adminBoardingState.error ? "Unable to load stay" :
            navigator.onLine ? "Loading stay…" : "Offline";
    }

    const dateLabel = stay.dropoff_date && stay.pickup_date
        ? `${formatAdminBoardingDate(stay.dropoff_date)} → ${formatAdminBoardingDate(stay.pickup_date)}`
        : formatAdminBoardingDate(visit.visit_date);
    let description = stay.issue || "Start boarding once when the pet arrives.";
    if (stay.status === "active") {
        description = pickup
            ? "End boarding when the pet has been picked up."
            : `Boarding is in progress. Pickup is ${formatAdminBoardingDate(stay.pickup_date)}.`;
    } else if (stay.status === "completed") {
        description = "This boarding stay has ended.";
    }
        if (nightDone) description = `This night is done. Boarding continues until pickup on ${formatAdminBoardingDate(stay.pickup_date)}.`;
    if (cancelled) description = "This reserved night was cancelled.";

    let actions = "";
    if (!cancelled && !stay.issue && stay.status === "scheduled" &&
        selectedAdminDate === today && today >= stay.dropoff_date && today <= stay.pickup_date) {
        actions = `<button type="button" class="primary-button admin-visit-action-button"
            data-boarding-action="start" data-boarding-visit-id="${visit.id}"
            ${ready ? "" : "disabled"}>Start Boarding</button>`;
    } else if (!cancelled && !stay.issue && stay.status === "active" && pickup) {
        actions = `<button type="button" class="primary-button admin-visit-action-button admin-finish-visit-button"
            data-boarding-action="end" data-boarding-visit-id="${stay.primary_visit_id}"
            ${ready && today >= stay.pickup_date ? "" : "disabled"}>End Boarding</button>`;
    }

    if (!navigator.onLine) {
        description += " Connect to the internet to update boarding status.";
    } else if (adminBoardingState.error) {
        description += " Boarding status couldn't load.";
    }
    if (!cancelled && canAddAdminBoardingUpdate(stay, visit.visit_date)) {
        actions += `<button type="button" class="primary-button admin-visit-action-button"
            data-boarding-update-visit="${stay.primary_visit_id}"
            data-boarding-update-date="${escapeHtml(visit.visit_date)}"
            ${ready ? "" : "disabled"}>Send Boarding Update</button>`;
    }

    // Boarding status and walks update live (portal-live-sync.js), so there is
    // no refresh button; "Try Again" only appears if loading failed.
    if (!cancelled && stay.id && stay.started_at) {
        actions += `<button type="button" class="secondary-button admin-visit-action-button"
            data-boarding-view-updates="${escapeHtml(stay.id)}" data-boarding-view-visit="${visit.id}">
            View Boarding Updates</button>`;
    }
    if (adminBoardingState.error) {
        actions += `<button type="button" class="secondary-button admin-visit-action-button"
            data-boarding-action="refresh" ${navigator.onLine ? "" : "disabled"}>Try Again</button>`;
    }

        const cardClass = nightDone ? "admin-service-card-completed"
        : !cancelled && stay.status === "active" ? "admin-service-card-in-progress"
        : !cancelled && stay.status === "completed" ? "admin-service-card-completed" : "";
    return `
        <article class="admin-service-card ${cardClass}">
            <div class="admin-service-top">
                <div>
                    <div class="admin-service-time">${escapeHtml(dateLabel)}</div>
                    <h5>${pickup ? "Boarding Pickup" : "Dog Boarding"}</h5>
                </div>
                <div class="admin-service-statuses">
                    <span class="service-status">${escapeHtml(status)}</span>
                    ${pickup ? "" : `<span class="service-status admin-payment-status">${escapeHtml(formatStatus(visit.payment_status))}</span>`}
                </div>
            </div>
            <div class="admin-service-main-grid">
                <div class="admin-service-detail">
                    <span>Client</span>
                    <strong>${escapeHtml(client?.full_name || client?.email || "Client")}</strong>
                    ${client?.phone ? `<small>${escapeHtml(client.phone)}</small>` : ""}
                </div>
                <div class="admin-service-detail">
                    <span>Pets</span>
                    <div class="service-pet-chips admin-service-pet-chips">
                        ${pets.map(pet => `<span class="service-pet-chip">${escapeHtml(pet.name)}</span>`).join("") || "Pet not assigned"}
                    </div>
                </div>
                <div class="admin-service-detail">
                    <span>${pickup ? "Pickup window" : "Reserved night"}</span>
                    <strong>${pickup ? escapeHtml(stay.pickup_window || "Arrange with client") : `$${Number(visit.price || 0).toFixed(2)}`}</strong>
                    ${pickup ? "<small>Pickup day</small>" : `<small>${escapeHtml(formatAdminBoardingDate(visit.visit_date))}</small>`}
                </div>
            </div>
            <div class="admin-visit-progress ${stay.status === "active" ? "admin-visit-progress-live" : ""}">
                <div class="admin-visit-progress-copy">
                    <strong>${escapeHtml(status)}</strong>
                    <span>${escapeHtml(description)}</span>
                    ${stay.started_at ? `<span>Arrived: ${escapeHtml(formatAdminBoardingTimestamp(stay.started_at))}</span>` : ""}
                    ${stay.ended_at ? `<span>Picked up: ${escapeHtml(formatAdminBoardingTimestamp(stay.ended_at))}</span>` : ""}
                </div>
                <div class="admin-completed-visit-actions">${actions}</div>
            </div>
            ${!cancelled && !stay.issue ? buildAdminBoardingWalkPanel(stay, visit.visit_date) : ""}
        </article>
    `;
}

// ========================================
// BOARDING WALK CONTROLS
// ========================================

const adminBoardingWalkMessages = new Map();
// The stay whose walk is starting right now: its button says "Starting Walk..." (GPS and the server can take a few seconds).
let adminBoardingWalkStarting = null;

function getAdminBoardingWalks(stayId) {
    return allVisitWalks.filter(walk => walk.boarding_stay_id === stayId)
        .sort((a, b) => new Date(b.started_at) - new Date(a.started_at) || Number(b.id) - Number(a.id));
}

function boardingWalkStopKey(id) { return `paws-in-stride-boarding-walk-stop-${id}`; }
function getAdminBoardingWalkFinish(walk) {
    const value = localStorage.getItem(boardingWalkStopKey(walk.id));
    return value ? JSON.parse(value) : loadPendingWalkFinish(walk.id);
}

function formatAdminBoardingWalkTime(value) {
    return new Date(value).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
}

function buildAdminBoardingWalkPanel(stay, date) {
    if (!stay?.id || !stay.started_at) return "";
    const walks = getAdminBoardingWalks(stay.id);
    const active = walks.find(walk => walk.status === "in_progress" || getAdminBoardingWalkFinish(walk));
    const completed = walks.filter(walk => walk.status === "completed" && walk.boarding_date === date);
    const today = date === adminBoardingToday();
    const locked = adminVisitActionBusy ? "disabled" : "";
    const button = (action, label, walk, disabled = false, extra = "secondary-button admin-visit-action-button") => `<button type="button"
        class="${extra}" data-boarding-walk-action="${action}"
        data-boarding-walk-stay="${stay.id}" data-boarding-walk-id="${walk?.id || ""}"
        ${disabled ? "disabled" : locked}>${label}</button>`;
    const message = adminBoardingWalkMessages.get(stay.id) || "";
    const messageHtml = `<p class="boarding-walk-message" role="status">${escapeHtml(message)}</p>`;
    let live = "";
    let startControl = "";
    if (active) {
        const finish = getAdminBoardingWalkFinish(active);
        const tracking = isWalkGpsTracking(active.id) && !activeWalkGpsTracker?.permissionErrorShown;
        const elapsed = finish?.duration_seconds ?? Math.max(0, Math.floor((Date.now() - new Date(active.started_at).getTime()) / 1000));
        const distance = finish?.distance_meters ?? (tracking ? activeWalkGpsTracker.distanceMeters : active.distance_meters);
        const controls = finish ? button("sync", "Sync Finished Walk", active, !navigator.onLine)
            : `${!tracking ? button("resume", "Resume GPS", active, !navigator.onLine) : ""}${button("finish", "Finish Boarding Walk", active)}`;
        live = `<section class="admin-boarding-walk-panel has-active-walk">
            <h6>${finish ? "Walk Finished · Waiting to Sync" : "Walk in Progress"}</h6>
            <div class="boarding-walk-totals">
                <span>Time <strong id="admin-walk-duration-${active.visit_id}">${formatWalkDuration(elapsed)}</strong></span>
                <span>Distance <strong id="admin-walk-distance-${active.visit_id}">${(Number(distance || 0) / 1609.344).toFixed(2)} mi</strong></span>
            </div>
            <p>Started at ${escapeHtml(formatAdminBoardingWalkTime(active.started_at))}</p>
            ${!finish && !tracking ? "<p>GPS is not recording on this device. Resume here only if this walk is no longer being tracked on another device.</p>" : ""}
            <div class="admin-completed-visit-actions">${controls}</div>
            ${messageHtml}
        </section>`;
    } else if (stay.status === "active" && today) {
        const starting = adminBoardingWalkStarting === stay.id;
        startControl = button("start", starting ? "Starting Walk..." : "Start Boarding Walk", null, starting || !navigator.onLine);
    }
    const heading = today ? "Today's Walks" : `Walks on ${formatAdminBoardingDate(date)}`;
    const rows = completed.map((walk, index) => `<div class="boarding-walk-row">
            <div class="boarding-walk-row-main">
                <strong>Walk ${completed.length - index} · ${escapeHtml(formatAdminBoardingWalkTime(walk.started_at))}</strong>
                <span>${Math.max(1, Math.round(Number(walk.duration_seconds || 0) / 60))} min · ${(Number(walk.distance_meters || 0) / 1609.344).toFixed(2)} mi</span>
            </div>
            ${button("route", "View Route", walk, !navigator.onLine, "secondary-button boarding-walk-route-button")}
            <div id="admin-boarding-walk-map-${walk.id}" class="boarding-walk-map" hidden></div>
        </div>`).join("");
    return `${live}<section class="admin-boarding-walk-panel admin-boarding-walk-list">
        <h6>${escapeHtml(heading)}</h6>
        ${startControl ? `<div class="admin-completed-visit-actions">${startControl}</div>` : ""}
        ${active ? "" : messageHtml}
        ${!navigator.onLine ? '<p>Connect to start or resume GPS. A walk already recording can continue, and its finish can be saved on this device.</p>' : ""}
        <div class="boarding-walk-history">${rows || `<p class="boarding-walk-empty">No walks yet${today ? " today" : ""}.</p>`}</div>
    </section>`;
}

async function refreshAdminBoardingWalks(stayId) {
    const { data, error } = await supabaseClient.from("visit_walks").select("*")
        .eq("boarding_stay_id", stayId).order("started_at", { ascending: false });
    if (error) throw error;
    for (const walk of data || []) replaceAdminVisitWalk(walk);
    // A finish already saved by this device is an authorized retry.
    for (const walk of getAdminBoardingWalks(stayId)) {
        if (getAdminBoardingWalkFinish(walk)) await finishAdminBoardingWalk(walk);
    }
    return getAdminBoardingWalks(stayId);
}

function requestAdminBoardingWalkLocation() {
    if (!navigator.geolocation) return Promise.reject(new Error("This device does not support GPS."));
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
        () => reject(new Error("Allow precise location access and try again before starting the walk.")),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }));
}

async function startAdminBoardingWalk(stay) {
    if (window.PawsNative) await window.PawsNative.prepare();
    if (!navigator.onLine) throw new Error("Connect to the internet to start a boarding walk.");
    if (activeWalkGpsTracker) throw new Error("Finish the walk being tracked on this device first.");
    const walks = await refreshAdminBoardingWalks(stay.id);
    if (walks.some(w => w.status === "in_progress" || getAdminBoardingWalkFinish(w) || loadPendingWalkGpsQueue(w.id).length)) {
        throw new Error("Resume or finish and sync the existing walk before starting another.");
    }
    await requestAdminBoardingWalkLocation();
    const key = `paws-in-stride-boarding-walk-request-${currentUser.id}-${stay.id}`;
    let token = localStorage.getItem(key);
    if (token && walks.some(w => w.tracking_session_id === token && w.status !== "in_progress")) {
        localStorage.removeItem(key); token = null;
    }
    if (!token) {
        token = createWalkTrackingSessionId();
        // Save BEFORE the request so a lost response can be retried safely.
        localStorage.setItem(key, token);
    }
    const { data: walk, error } = await supabaseClient.rpc("admin_start_boarding_walk", {
        p_stay_id: stay.id, p_tracking_session_id: token
    });
    if (error) throw error;
    if (!walk?.id || walk.boarding_stay_id !== stay.id) throw new Error("The walk could not be confirmed. Wait a moment for it to appear before trying again.");
    replaceAdminVisitWalk(walk);
    if (walk.status !== "in_progress") throw new Error("That walk has already finished. You can start a new one.");
    await startWalkGpsTracking(walk);
    startWalkUiTimer();
}

async function finishAdminBoardingWalk(walk) {
    if (window.PawsNative) await window.PawsNative.beforeFinish(walk);
    if (!walk?.boarding_stay_id) throw new Error("Boarding walk not found.");
    let finish = getAdminBoardingWalkFinish(walk);
    let tracker = activeWalkGpsTracker && Number(activeWalkGpsTracker.walkId) === Number(walk.id)
        ? activeWalkGpsTracker : null;
    if (!finish) {
        if (walk.status !== "in_progress") throw new Error("This walk has already finished.");
        const queue = tracker?.pendingQueue || loadPendingWalkGpsQueue(walk.id);
        const ended = new Date();
        finish = {
            ended_at: ended.toISOString(),
            duration_seconds: Math.max(0, Math.round((ended.getTime() - new Date(walk.started_at).getTime()) / 1000)),
            distance_meters: Number(tracker?.distanceMeters ?? queue.at(-1)?.distance_meters_total ?? walk.distance_meters ?? 0).toFixed(2),
            point_count: Number(tracker?.pointCount ?? queue.at(-1)?.point_count_total ?? walk.point_count ?? 0),
            saved_at: ended.toISOString()
        };
        // Strict writes: if storage is full, do not silently discard the finish.
        localStorage.setItem(getWalkGpsQueueStorageKey(walk.id), JSON.stringify(queue));
        localStorage.setItem(boardingWalkStopKey(walk.id), JSON.stringify(finish));
    }
    if (tracker) {
        await stopWalkGpsTracking(walk.id);
        // Let the existing writer finish before the finish-sync writer starts.
        if (tracker.flushPromise) await tracker.flushPromise;
        localStorage.setItem(getWalkGpsQueueStorageKey(walk.id), JSON.stringify(tracker.pendingQueue));
    }
    savePendingWalkFinish(walk.id, finish);
    localStorage.removeItem(boardingWalkStopKey(walk.id));
    if (!navigator.onLine) return false;
    return await syncPendingWalkFinish(walk.id, false);
}

// Routes that are open stay open when the schedule redraws (live updates redraw it often):
// walk id -> the box with its map (null while it's still loading).
const adminOpenBoardingRoutes = new Map();
const adminBoardingRouteBox = walkId => document.getElementById(`admin-boarding-walk-map-${walkId}`);

function restoreAdminBoardingRoutes() {
    adminOpenBoardingRoutes.forEach((drawn, walkId) => {
        const mount = adminBoardingRouteBox(walkId);
        if (!mount) return;
        if (drawn && drawn !== mount) { mount.replaceWith(drawn); drawn.hidden = false; }
        else if (!drawn) { mount.hidden = false; if (!mount.textContent.trim()) mount.textContent = "Loading route…"; }
        const button = document.querySelector(`[data-boarding-walk-action="route"][data-boarding-walk-id="${walkId}"]`);
        if (button) button.textContent = "Hide Route";
    });
}

async function showAdminBoardingWalkRoute(walk) {
    let mount = adminBoardingRouteBox(walk.id);
    if (!mount) return;
    mount.hidden = false;
    mount.textContent = "Loading route…";
    const points = [];
    let sequence = -1;
    while (true) {
        const { data, error } = await supabaseClient.from("visit_walk_points")
            .select("sequence_number, latitude, longitude")
            .eq("walk_id", walk.id).gt("sequence_number", sequence)
            .order("sequence_number", { ascending: true }).limit(1000);
        if (error) throw error;
        if (!data?.length) break;
        points.push(...data); sequence = data.at(-1).sequence_number;
        if (data.length < 1000) break;
    }
    if (!adminOpenBoardingRoutes.has(Number(walk.id))) return;   // closed while it was loading
    // the schedule may have redrawn while the points loaded: draw in the box that's on screen now
    mount = adminBoardingRouteBox(walk.id);
    if (!mount) return;
    mount.hidden = false;
    if (points.length < 2) { mount.textContent = "Not enough GPS points to draw this route."; return; }
    if (!window.google?.maps) { mount.innerHTML = `<p data-pis-tone="error">The map could not load. Refresh the page and try again.</p>`; return; }
    mount.textContent = "";
    renderAdminGoogleWalkRoute(mount, points);
    adminOpenBoardingRoutes.set(Number(walk.id), mount);
}

async function handleAdminBoardingWalkAction(button) {
    if (button.disabled || adminVisitActionBusy) return;
    const action = button.dataset.boardingWalkAction;
    const stayId = button.dataset.boardingWalkStay;
    if (!["start", "resume", "finish", "sync", "refresh", "route"].includes(action)) return;
    adminVisitActionBusy = true; button.disabled = true;
    let preserveRoute = false;
    try {
        const stay = adminBoardingState.stays.find(s => s.id === stayId);
        const visit = allVisits.find(v => Number(v.id) === Number(stay?.primary_visit_id));
        if (!stay || !visit) throw new Error("Boarding status is still loading. Try again in a moment.");
        let walk = getAdminBoardingWalks(stayId).find(w => Number(w.id) === Number(button.dataset.boardingWalkId));
        adminBoardingWalkMessages.delete(stayId);
        if (action === "route") {
            if (!walk || walk.status !== "completed") throw new Error("Completed walk not found.");
            preserveRoute = true;
            const walkId = Number(walk.id);
            if (adminOpenBoardingRoutes.has(walkId)) {
                adminOpenBoardingRoutes.delete(walkId);
                const mount = adminBoardingRouteBox(walkId);
                if (mount) mount.hidden = true;
                button.textContent = "View Route";
                return;
            }
            adminOpenBoardingRoutes.set(walkId, null);
            button.textContent = "Hide Route";
            try { await showAdminBoardingWalkRoute(walk); }
            catch (error) { adminOpenBoardingRoutes.delete(walkId); preserveRoute = false; throw error; }
            return;
        }
        if (action === "refresh") { await refreshAdminBoardingWalks(stayId); return; }
        if (action === "start") {
            if (!await confirmAdminBoardingAction("walk-start", visit, stay)) return;
            adminBoardingWalkStarting = stayId;
            if (button.isConnected) button.textContent = "Starting Walk...";
            await startAdminBoardingWalk(stay);
            adminBoardingWalkMessages.set(stayId, "Walk started. Keep this page open while tracking.");
            return;
        }
        if (!walk) throw new Error("Walk not found. Close this visit, open it again and try again.");
        if (action === "sync" || getAdminBoardingWalkFinish(walk)) {
            const synced = await finishAdminBoardingWalk(walk);
            adminBoardingWalkMessages.set(stayId, synced ? "Walk saved. Boarding is still active unless already ended." : "Finish saved on this device. Connect and tap Sync Finished Walk.");
            return;
        }
        if (!await confirmAdminBoardingAction(action === "finish" ? "walk-finish" : "walk-resume", visit, stay)) return;
        if (action === "finish") {
            const synced = await finishAdminBoardingWalk(walk);
            adminBoardingWalkMessages.set(stayId, synced ? "Walk saved. Boarding is still active." : "Finish saved on this device. Connect and tap Sync Finished Walk.");
        } else {
            if (!navigator.onLine) throw new Error("Connect to resume GPS tracking.");
            if (activeWalkGpsTracker && Number(activeWalkGpsTracker.walkId) !== Number(walk.id)) throw new Error("Another walk is being tracked on this device.");
            await refreshAdminBoardingWalks(stayId);
            walk = getAdminBoardingWalks(stayId).find(w => Number(w.id) === Number(button.dataset.boardingWalkId));
            if (!walk || walk.status !== "in_progress" || getAdminBoardingWalkFinish(walk)) throw new Error("This walk is no longer active.");
            await requestAdminBoardingWalkLocation();
            if (activeWalkGpsTracker?.permissionErrorShown) await stopWalkGpsTracking(walk.id);
            await startWalkGpsTracking(walk); startWalkUiTimer();
            adminBoardingWalkMessages.set(stayId, "GPS resumed. Tracking gaps cannot be recreated.");
        }
    } catch (error) {
        console.error("Boarding walk error:", error);
        const message = error?.message || "The walk could not be updated. Try again.";
        adminBoardingWalkMessages.set(stayId, message);
        // the walk panel's message can be below what's on screen: show it at the top too
        try { window.pisNotice?.(message, "error"); } catch (noticeError) { /* the panel message is still there */ }
    } finally {
        adminBoardingWalkStarting = null;
        adminVisitActionBusy = false;
        // If the schedule redrew while this was busy, its buttons were drawn switched off: redraw them on.
        if (!preserveRoute || !button.isConnected) renderAdminDayServices();
        else button.disabled = false;
    }
}

document.getElementById("admin-day-services")?.addEventListener("click", event => {
    const button = event.target.closest("[data-boarding-walk-action]");
    if (!button) return;
    event.preventDefault();
    void handleAdminBoardingWalkAction(button);
});

// ========================================
// BOARDING UPDATE EDITOR
// ========================================

let adminBoardingEditor = null;

function getAdminBoardingDateFromTimestamp(value) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date(value));
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function canAddAdminBoardingUpdate(stay, date) {
    return Boolean(stay?.id && stay.started_at &&
        ["active", "completed"].includes(stay.status) &&
        date >= getAdminBoardingDateFromTimestamp(stay.started_at) &&
        date <= adminBoardingToday() &&
        (!stay.ended_at || date <= getAdminBoardingDateFromTimestamp(stay.ended_at)));
}

// IndexedDB keeps the notes AND photo blobs on this device until published.
function boardingDraftStore(action, key, value) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open("paws-in-stride-boarding-drafts", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("drafts", { keyPath: "key" });
        request.onerror = () => reject(new Error("The boarding draft could not be saved on this device."));
        request.onblocked = () => reject(new Error("Close other portal tabs and try opening this draft again."));
        request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction("drafts", action === "get" ? "readonly" : "readwrite");
            const store = tx.objectStore("drafts");
            const operation = action === "get" ? store.get(key)
                : action === "delete" ? store.delete(key) : store.put(value);
            tx.oncomplete = () => { db.close(); resolve(operation.result); };
            tx.onerror = tx.onabort = () => {
                db.close();
                reject(new Error("The boarding draft could not be saved. Check available storage on this device."));
            };
        };
    });
}

function newAdminBoardingDraft(state) {
    return {
        key: `${currentUser.id}:${state.stay.id}:${state.date}`,
        request_id: crypto.randomUUID(),
        stay_id: state.stay.id,
        visit_id: state.stay.primary_visit_id,
        date: state.date,
        notes: "",
        care: getAdminPetsForVisit(state.visit).map(pet => ({
            pet_id: Number(pet.id), fed: false, fresh_water: false, pee: false, poop: false
        })),
        photos: [],
        locked: false
    };
}

function saveAdminBoardingDraft(state) {
    const snapshot = structuredClone(state.draft);
    state.saveChain = (state.saveChain || Promise.resolve()).catch(() => {}).then(
        () => boardingDraftStore("put", snapshot.key, snapshot)
    );
    return state.saveChain;
}

function setAdminBoardingEditorMessage(state, text) {
    const target = state.dialog.querySelector("[data-boarding-message]");
    if (target) target.textContent = text;
}

function collectAdminBoardingDraft(state) {
    if (state.draft.locked) return;
    state.draft.notes = state.dialog.querySelector("[data-boarding-notes]").value;
    for (const care of state.draft.care) {
        for (const flag of ["fed", "fresh_water", "pee", "poop"]) {
            care[flag] = state.dialog.querySelector(
                `[data-boarding-pet="${care.pet_id}"][data-boarding-care="${flag}"]`
            )?.checked || false;
        }
    }
}

function updateAdminBoardingEditorControls(state) {
    state.dialog.querySelector("[data-boarding-fields]").disabled = state.busy || state.draft.locked;
    state.dialog.querySelector("[data-boarding-close]").disabled = state.busy;
    const send = state.dialog.querySelector("[data-boarding-send]");
    send.disabled = state.busy || state.published;
    send.textContent = state.busy ? "Sending…" : state.published ? "Saved ✓"
        : state.draft.locked ? "Retry Send" : "Send Boarding Update";
}

function renderAdminBoardingPhotoDrafts(state) {
    for (const url of state.previewUrls || []) URL.revokeObjectURL(url);
    state.previewUrls = [];
    state.dialog.querySelector("[data-boarding-photo-previews]").innerHTML = state.draft.photos.map(photo => {
        const url = URL.createObjectURL(photo.blob);
        state.previewUrls.push(url);
                return `<div class="boarding-photo-preview">
            <img src="${escapeHtml(url)}" alt="Selected boarding photo">
            <button type="button" data-boarding-remove-photo="${photo.id}"
                aria-label="Remove photo" ${state.draft.locked ? "disabled" : ""}>×</button>
            ${photo === state.draft.photos[0] && window.PisCover
                ? window.PisCover.pillHtml(`data-boarding-cover-photo="${escapeHtml(photo.id)}"`, state.draft.locked) : ""}
        </div>`;
        }).join("") + (state.draft.photos.length && window.PisCover
        ? `<p class="pis-cover-hint">The first photo is the cover on your client's Home screen.${state.draft.photos.length > 1 ? " Hold and drag a photo to change the order." : ""}</p>` : "");
}

function renderAdminBoardingDraftForm(state) {
    const form = state.dialog.querySelector("[data-boarding-compose]");
    const pets = getAdminPetsForVisit(state.visit);
    form.innerHTML = `
        <fieldset data-boarding-fields>
            <label class="boarding-field-label" for="boarding-update-notes">Update notes</label>
            <textarea id="boarding-update-notes" data-boarding-notes maxlength="5000" rows="4"
                placeholder="How is their pet doing?">${escapeHtml(state.draft.notes)}</textarea>
            <details class="boarding-care-details">
                <summary>Care details (optional)</summary>
                ${state.draft.care.map(care => `<div class="boarding-care-pet">
                    <strong>${escapeHtml(pets.find(p => Number(p.id) === care.pet_id)?.name || "Pet")}</strong>
                    <div class="boarding-care-options">
                        ${[["fed", "Fed"], ["fresh_water", "Fresh water"], ["pee", "Pee"], ["poop", "Poop"]]
                            .map(([flag, label]) => `<label><input type="checkbox"
                                data-boarding-pet="${care.pet_id}" data-boarding-care="${flag}"
                                ${care[flag] ? "checked" : ""}> ${label}</label>`).join("")}
                    </div>
                </div>`).join("") || "<p>No pets are attached to this booking.</p>"}
            </details>
            <label class="boarding-field-label" for="boarding-update-photos">Photos</label>
            <input id="boarding-update-photos" data-boarding-photo-input type="file"
                accept="image/jpeg,image/png,image/webp" multiple>
            <small>Up to 12 photos, 10 MB each. JPEG, PNG or WebP.</small>
            <div class="boarding-photo-grid" data-boarding-photo-previews></div>
        </fieldset>
        <p class="boarding-editor-message" data-boarding-message role="status" aria-live="polite"></p>
        <button type="submit" class="primary-button" data-boarding-send>Send Boarding Update</button>
    `;
    renderAdminBoardingPhotoDrafts(state);
    updateAdminBoardingEditorControls(state);
    if (state.draft.locked) {
        setAdminBoardingEditorMessage(state,
            "An earlier send needs to be retried. Its content is kept unchanged so retrying cannot create a second copy.");
    }
}

// Photos are stored as <first night's visit id>/boarding-<update request id>-<photo id>.jpg.
// If the database hands back an update without its photo list, find its files
// in storage instead, so photos always show for staff.
async function listAdminBoardingStoredPhotos(stayId) {
    const stay = adminBoardingState.stays.find(item => String(item.id) === String(stayId));
    if (!stay?.primary_visit_id) return [];
    const folder = String(stay.primary_visit_id);
    const { data, error } = await supabaseClient.storage.from(VISIT_MEDIA_BUCKET)
        .list(folder, { limit: 1000, search: "boarding-", sortBy: { column: "created_at", order: "asc" } });
    if (error) { console.warn("Boarding photo lookup:", error); return []; }
    return (data || []).filter(file => /^boarding-.+\.jpg$/i.test(file.name || ""))
        .map(file => ({ ...file, path: `${folder}/${file.name}` }));
}

async function loadAdminBoardingUpdates(stayId, date = null) {
    let query = supabaseClient.from("boarding_updates")
        .select("id, request_id, update_date, notes, created_at, published_at, boarding_update_photos(id, storage_path, caption, sort_order), boarding_update_pet_care(pet_id, fed, fresh_water, pee, poop)")
        .eq("stay_id", stayId);
    if (date) query = query.eq("update_date", date);
    const { data, error } = await query.not("published_at", "is", null).order("created_at", { ascending: false });
    if (error) throw error;
    const sorted = [...(data || [])].sort((a, b) => new Date(b.published_at) - new Date(a.published_at));
    let stored = null;
    for (const update of sorted) {
        if ((update.boarding_update_photos || []).length || !update.request_id) continue;
        stored ||= await listAdminBoardingStoredPhotos(stayId);
        update.boarding_update_photos = stored
            .filter(file => file.name.startsWith(`boarding-${update.request_id}-`))
            .map((file, index) => ({ id: file.name, storage_path: file.path, caption: "", sort_order: index }));
    }
    return Promise.all(sorted.map(async update => {
        const photos = await Promise.all((update.boarding_update_photos || [])
            .sort((a, b) => a.sort_order - b.sort_order).map(async photo => {
                if (window.PisPhotosReady) return { ...photo, url: await window.PisPhotosReady.signed(VISIT_MEDIA_BUCKET, photo.storage_path) };
                const result = await supabaseClient.storage.from(VISIT_MEDIA_BUCKET)
                    .createSignedUrl(photo.storage_path, 3600);
                return { ...photo, url: result.error ? null : result.data?.signedUrl };
            }));
        return { ...update, photos };
    }));
}

function renderAdminBoardingUpdate(update, { timeOnly = false } = {}) {
    const when = timeOnly ? formatAdminBoardingWalkTime(update.published_at) : formatAdminBoardingTimestamp(update.published_at);
    return `
        <article class="boarding-saved-update">
            <strong>${escapeHtml(when)}</strong>
            ${update.notes ? `<p class="boarding-update-note">${escapeHtml(update.notes)}</p>` : ""}
            ${(update.boarding_update_pet_care || []).map(care => {
                const flags = [["fed", "Fed"], ["fresh_water", "Fresh water"], ["pee", "Pee"], ["poop", "Poop"]]
                    .filter(([key]) => care[key]).map(([, label]) => label);
                return flags.length ? `<p><strong>${escapeHtml(allPets.find(p => Number(p.id) === Number(care.pet_id))?.name || "Pet")}:</strong>
                    ${escapeHtml(flags.join(" · "))}</p>` : "";
            }).join("")}
            <div class="boarding-photo-grid">${update.photos.map(photo => photo.url
                ? `<a href="${escapeHtml(photo.url)}" target="_blank" rel="noopener noreferrer">
                    <img src="${escapeHtml(photo.url)}" alt="Boarding photo" loading="lazy"></a>`
                : "<span>Photo unavailable</span>").join("")}</div>
        </article>`;
}

// ========================================
// VIEW BOARDING UPDATES (read only, whole stay)
// ========================================
let adminBoardingViewer = null;

async function loadAdminBoardingViewer(state) {
    const mount = state.dialog.querySelector("[data-boarding-viewer-list]");
    // the walking paws until the updates and the first photos are in, then all at once (photos-ready.js)
    const ready = window.PisPhotosReady;
    const job = !state.loadedOnce && ready ? ready.begin(mount, { label: "Loading Updates", color: "#e07a1f" }) : null;
    if (!state.loadedOnce && !job) mount.textContent = "Loading updates…";
    try {
        const updates = await loadAdminBoardingUpdates(state.stay.id);
        if (adminBoardingViewer !== state) return;
        state.loadedOnce = true;
        const days = [];
        for (const update of updates) {
            const day = update.update_date || String(update.published_at).slice(0, 10);
            let group = days.find(item => item.day === day);
            if (!group) days.push(group = { day, updates: [] });
            group.updates.push(update);
        }
        days.sort((a, b) => b.day.localeCompare(a.day));
        const html = days.map(group => `
            <section class="boarding-viewer-day">
                <h3>${escapeHtml(new Date(`${group.day}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }))}</h3>
                ${group.updates.map(update => renderAdminBoardingUpdate(update, { timeOnly: true })).join("")}
            </section>`).join("") || "<p class=\"boarding-viewer-empty\">No updates sent yet. Tap Send Boarding Update to send the first one.</p>";
        if (ready) { ready.fill(mount, html); await ready.ready(job); }
        else mount.innerHTML = html;
    } catch (error) {
        console.error("Boarding updates error:", error);
        ready?.finish(job);
        if (adminBoardingViewer === state && !state.loadedOnce) {
            mount.innerHTML = `<p data-pis-tone="error">Updates couldn't load.</p><button type="button" class="secondary-button" data-boarding-viewer-retry>Try Again</button>`;
        }
    }
}

function closeAdminBoardingViewer(state) {
    state.dialog.close();
    state.dialog.remove();
    if (adminBoardingViewer === state) adminBoardingViewer = null;
}

function openAdminBoardingViewer(stayId, visitId) {
    if (adminBoardingViewer) closeAdminBoardingViewer(adminBoardingViewer);
    const stay = adminBoardingState.stays.find(item => String(item.id) === String(stayId));
    const visit = allVisits.find(item => Number(item.id) === Number(visitId));
    if (!stay || !visit) throw new Error("Boarding stay not found. Try again in a moment.");
    const pets = getAdminPetsForVisit(visit).map(pet => pet.name).join(" & ") || "Boarding";
    const dates = stay.dropoff_date && stay.pickup_date
        ? `${formatAdminBoardingDate(stay.dropoff_date)} → ${formatAdminBoardingDate(stay.pickup_date)}` : "";
    const dialog = document.createElement("dialog");
    dialog.className = "boarding-update-dialog boarding-viewer-dialog";
    dialog.setAttribute("aria-labelledby", "boarding-viewer-title");
    dialog.innerHTML = `
        <header class="boarding-editor-header">
            <div><small>PAWS IN STRIDE</small><h2 id="boarding-viewer-title">Boarding Updates</h2>
                <p>${escapeHtml(pets)}${dates ? ` · ${escapeHtml(dates)}` : ""}</p></div>
            <button type="button" data-boarding-close data-boarding-viewer-close aria-label="Close boarding updates">×</button>
        </header>
        <div class="boarding-editor-body" data-boarding-viewer-list></div>`;
    document.body.appendChild(dialog);
    const state = { dialog, stay, visit, loadedOnce: false };
    adminBoardingViewer = state;
    dialog.addEventListener("cancel", event => { event.preventDefault(); closeAdminBoardingViewer(state); });
    dialog.addEventListener("click", event => {
        if (event.target.closest("[data-boarding-viewer-close]")) closeAdminBoardingViewer(state);
        else if (event.target.closest("[data-boarding-viewer-retry]")) void loadAdminBoardingViewer(state);
    });
    dialog.showModal();
    void loadAdminBoardingViewer(state);
}

document.getElementById("admin-day-services")?.addEventListener("click", event => {
    const button = event.target.closest("[data-boarding-view-updates]");
    if (!button || button.disabled) return;
    event.preventDefault();
    try { openAdminBoardingViewer(button.dataset.boardingViewUpdates, button.dataset.boardingViewVisit); }
    catch (error) { (window.pisNotice || window.alert)(error.message || "Boarding updates could not be opened."); }
});

async function loadAdminBoardingUpdateHistory(state) {
    const mount = state.dialog.querySelector("[data-boarding-history]");
    const ready = window.PisPhotosReady;
    const job = ready ? ready.begin(mount, { label: "Loading Updates", color: "#e07a1f", small: true }) : null;
    if (!job) mount.textContent = "Loading updates…";
    try {
        const updates = await loadAdminBoardingUpdates(state.stay.id, state.date);
        if (adminBoardingEditor !== state) return;
        const html = updates.map(update => renderAdminBoardingUpdate(update)).join("") ||
            "<p>No updates sent for this day yet.</p>";
        if (ready) { ready.fill(mount, html); await ready.ready(job); }
        else mount.innerHTML = html;
    } catch (error) {
        console.error("Boarding update history error:", error);
        ready?.finish(job);
        if (adminBoardingEditor === state) mount.innerHTML = `<p data-pis-tone="error">Updates could not be loaded. Close and reopen this window to retry.</p>`;
    }
}

async function closeAdminBoardingEditor(state) {
    if (state.busy) return;
    try {
        collectAdminBoardingDraft(state);
        await saveAdminBoardingDraft(state);
        state.dialog.close();
        state.dialog.remove();
        for (const url of state.previewUrls || []) URL.revokeObjectURL(url);
        if (adminBoardingEditor === state) adminBoardingEditor = null;
    } catch (error) {
        setAdminBoardingEditorMessage(state, error.message);
    }
}

async function addAdminBoardingPhotos(state, files) {
    if (state.busy || state.draft.locked) return;
    collectAdminBoardingDraft(state);
    state.busy = true;
    updateAdminBoardingEditorControls(state);
    try {
        if (state.draft.photos.length + files.length > 12) throw new Error("Use up to 12 photos per update.");
        for (const file of files) {
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
                throw new Error("Choose JPEG, PNG or WebP photos no larger than 10 MB each.");
            }
        }
        for (const file of files) {
            setAdminBoardingEditorMessage(state, `Preparing ${file.name}…`);
            const { displayBlob } = await buildVisitPhotoVersions(file);
            const id = crypto.randomUUID();
            state.draft.photos.push({
                id, name: file.name, blob: displayBlob,
                path: `${state.draft.visit_id}/boarding-${state.draft.request_id}-${id}.jpg`,
                uploaded: false
            });
            await saveAdminBoardingDraft(state);
        }
        setAdminBoardingEditorMessage(state, "Photos added to your draft.");
    } catch (error) {
        setAdminBoardingEditorMessage(state, error.message || "A photo could not be prepared. Try another image.");
    } finally {
        state.busy = false;
        state.dialog.querySelector("[data-boarding-photo-input]").value = "";
        renderAdminBoardingPhotoDrafts(state);
        updateAdminBoardingEditorControls(state);
    }
}

// After an update is sent, save any cover framing set on its photos (never blocks the update).
async function saveAdminDraftCovers(photos) {
    if (!window.PisCover) return;
    for (const photo of photos || []) {
        if (!photo?.cover || !photo.path) continue;
        try { await window.PisCover.save(photo.path, photo.cover); }
        catch (error) { console.warn("Cover not saved:", error?.message || error); }
    }
}

// A draft photo kept on this phone (IndexedDB) can still show on screen but fail to upload
// ("Load failed"): an iPhone doesn't always let a saved photo be sent again. So each photo is
// uploaded from a fresh copy made in memory, and if the saved copy can't be read at all, it is
// rebuilt from its preview on screen. Null when neither works (remove the photo and add it again).
async function freshAdminDraftPhoto(photo, dialog) {
    try {
        const bytes = await photo.blob.arrayBuffer();
        if (bytes.byteLength) return new Blob([bytes], { type: "image/jpeg" });
    } catch (error) {
        console.warn("Draft photo could not be read, using its preview:", error?.message || error);
    }
    const tile = [...(dialog?.querySelectorAll(".boarding-photo-preview") || [])].find(item =>
        item.querySelector(`[data-boarding-remove-photo="${photo.id}"], [data-sit-remove-photo="${photo.id}"]`));
    const img = tile?.querySelector("img");
    if (!img) return null;
    if (!img.complete) await new Promise(done => { img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); setTimeout(done, 4000); });
    if (!img.naturalWidth) return null;
    try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        const blob = await new Promise(done => canvas.toBlob(done, "image/jpeg", 0.9));
        return blob?.size ? blob : null;
    } catch (error) {
        console.warn("Draft photo preview could not be copied:", error?.message || error);
        return null;
    }
}

// A dropped connection says so in plain words (Safari's own words are "Load failed").
function adminSendTrouble(error, fallback) {
    const text = String(error?.message || "").trim();
    if (!text || /^(typeerror:\s*)?(load failed|failed to fetch|networkerror|network request failed|the network connection was lost)/i.test(text)) {
        return navigator.onLine === false ? "You're offline." : "The connection dropped while sending.";
    }
    return text || fallback;
}

function boardingPublishPayload(draft) {
    return {
        p_stay_id: draft.stay_id,
        p_request_id: draft.request_id,
        p_update_date: draft.date,
        p_notes: draft.notes.trim(),
        p_pet_care: draft.care,
        p_photos: draft.photos.map(photo => ({ storage_path: photo.path, caption: "" }))
    };
}

async function sendAdminBoardingUpdate(state) {
    if (state.busy || state.published) return;
    collectAdminBoardingDraft(state);
    state.busy = true;
    updateAdminBoardingEditorControls(state);
    let rpcSent = false;
    try {
        if (!navigator.onLine) throw new Error("You're offline. Your draft stays on this device; reconnect and send it again.");
        if (!state.draft.notes.trim() && !state.draft.photos.length &&
            !state.draft.care.some(c => c.fed || c.fresh_water || c.pee || c.poop)) {
            throw new Error("Add a note, photo or care update first.");
        }

        // Freeze content before the first upload. A retry uses identical IDs,
        // blobs and payload even if the first server response was lost.
        state.draft.locked = true;
        await saveAdminBoardingDraft(state);
        for (let index = 0; index < state.draft.photos.length; index++) {
            const photo = state.draft.photos[index];
            if (photo.uploaded) continue;
            setAdminBoardingEditorMessage(state, `Uploading photo ${index + 1} of ${state.draft.photos.length}…`);
            const body = await freshAdminDraftPhoto(photo, state.dialog);
            if (!body) throw new Error(`Photo ${index + 1} can't be read on this phone anymore. Remove it and add it again.`);
            photo.blob = body;
            const { error } = await supabaseClient.storage.from(VISIT_MEDIA_BUCKET)
                .upload(photo.path, body, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
            if (error && String(error.statusCode || error.status) !== "409" &&
                !/already exists|duplicate/i.test(error.message || "")) throw error;
            photo.uploaded = true;
            await saveAdminBoardingDraft(state);
        }
        setAdminBoardingEditorMessage(state, "Saving boarding update…");
        rpcSent = true;
        const { data, error } = await supabaseClient.rpc(
            "admin_publish_boarding_update", boardingPublishPayload(state.draft)
        );
        if (error) throw error;
                if (!data?.id || !data.published_at) throw new Error("The save could not be confirmed. Retry Send to check it safely.");
        state.published = true;
        await saveAdminDraftCovers(state.draft.photos);

        await boardingDraftStore("delete", state.draft.key);
        state.draft = newAdminBoardingDraft(state);
        await saveAdminBoardingDraft(state);
        state.published = false;
        renderAdminBoardingDraftForm(state);
        setAdminBoardingEditorMessage(state, "Boarding update saved ✓ You can add more for this day.");
        await loadAdminBoardingUpdateHistory(state);
    } catch (error) {
        console.error("Boarding update save error:", error);
        const trouble = adminSendTrouble(error, "The update could not be sent.");
        const rejected = /^[0-9A-Z]{5}$/.test(String(error?.code || "")) || /^4\d\d$/.test(String(error?.statusCode || error?.status || ""));
        if (state.published) {
            setAdminBoardingEditorMessage(state, "Your update was saved, but the local draft could not be reset. Close and reopen this window before creating another update.");
        } else if (state.draft.locked && (!rpcSent || rejected)) {
            // Nothing was saved, so the draft opens up again: change it, remove a photo, or send again.
            state.draft.locked = false;
            try { await saveAdminBoardingDraft(state); } catch { /* still editable here */ }
            state.busy = false;
            renderAdminBoardingDraftForm(state);
            setAdminBoardingEditorMessage(state, `${trouble} Your draft is kept on this device. You can change it and send again.`);
        } else {
            setAdminBoardingEditorMessage(state, `${trouble} Your draft is kept on this device. Tap Retry Send.`);
        }
    } finally {
        state.busy = false;
        updateAdminBoardingEditorControls(state);
    }
}

async function openAdminBoardingEditor(visitId, date) {
    if (adminBoardingEditor) { adminBoardingEditor.dialog.focus(); return; }
    const visit = allVisits.find(item => Number(item.id) === Number(visitId));
    if (!visit || !isAdminBoardingService(visit)) throw new Error("Boarding booking not found.");
    if (!navigator.onLine) throw new Error("Reconnect to open boarding updates. Saved drafts remain on this device.");
    const { data: stay, error } = await supabaseClient.rpc("admin_prepare_boarding_stay", { p_visit_id: visit.id });
    if (error) throw error;
    if (!canAddAdminBoardingUpdate(stay, date)) throw new Error("Choose a day when the pet was boarding, up to today.");

    const dialog = document.createElement("dialog");
    dialog.className = "boarding-update-dialog";
    dialog.setAttribute("aria-labelledby", "boarding-editor-title");
    const state = { dialog, stay, visit, date, busy: false, published: false, previewUrls: [] };
    const draftKey = `${currentUser.id}:${stay.id}:${date}`;
    state.draft = await boardingDraftStore("get", draftKey) || newAdminBoardingDraft(state);

    // If a response was lost, recognize the already-published request before
    // opening a new editable draft. The original update remains in history.
    if (state.draft.locked) {
        const check = await supabaseClient.from("boarding_updates").select("id, published_at")
            .eq("request_id", state.draft.request_id).eq("stay_id", stay.id).maybeSingle();
        if (check.error) throw check.error;
        if (check.data?.published_at) {
            state.draft = newAdminBoardingDraft(state);
            await saveAdminBoardingDraft(state);
        } else if (!check.data) {
            // The database never got it: open the draft up again (same request, so a send stays single).
            state.draft.locked = false;
            state.resumed = true;
            await saveAdminBoardingDraft(state);
        }
    }

    dialog.innerHTML = `
        <header class="boarding-editor-header">
            <div><small>PAWS IN STRIDE</small><h2 id="boarding-editor-title">Boarding update</h2>
                <p>${escapeHtml(getAdminPetsForVisit(visit).map(pet => pet.name).join(" & ") || "Pet update")}
                    · ${escapeHtml(formatAdminBoardingDate(date))}</p></div>
            <button type="button" data-boarding-close aria-label="Close boarding updates">×</button>
        </header>
        <div class="boarding-editor-body">
            <p class="boarding-draft-help">Drafts stay on this device until sent. Add as many updates throughout the day as you like.</p>
            <form data-boarding-compose></form>
            <h3>Updates for this day</h3>
            <div data-boarding-history></div>
        </div>`;
    document.body.appendChild(dialog);
    adminBoardingEditor = state;
    renderAdminBoardingDraftForm(state);
    if (state.resumed) setAdminBoardingEditorMessage(state, "Your last send didn't finish. Check this update and send it again.");
    dialog.addEventListener("cancel", event => { event.preventDefault(); void closeAdminBoardingEditor(state); });
    dialog.querySelector("[data-boarding-close]").addEventListener("click", () => void closeAdminBoardingEditor(state));
    dialog.querySelector("[data-boarding-compose]").addEventListener("submit", event => {
        event.preventDefault(); void sendAdminBoardingUpdate(state);
    });
    dialog.addEventListener("input", event => {
        if (!event.target.matches("[data-boarding-notes], [data-boarding-care]")) return;
        collectAdminBoardingDraft(state);
        void saveAdminBoardingDraft(state).catch(error => setAdminBoardingEditorMessage(state, error.message));
    });
    dialog.addEventListener("change", event => {
        if (event.target.matches("[data-boarding-photo-input]")) {
            void addAdminBoardingPhotos(state, Array.from(event.target.files || []));
        }
    });
        dialog.addEventListener("click", async event => {
        const cover = event.target.closest("[data-boarding-cover-photo]");
        if (cover) {
            if (state.busy || state.draft.locked || !window.PisCover) return;
            const photo = state.draft.photos.find(item => item.id === cover.dataset.boardingCoverPhoto);
            const img = cover.closest(".boarding-photo-preview")?.querySelector("img");
            if (!photo || !img) return;
            const result = await window.PisCover.edit({ src: img.src, box: photo.cover });
            if (!result) return;
            collectAdminBoardingDraft(state);
            if (result.reset) delete photo.cover; else photo.cover = result.box;
            try { await saveAdminBoardingDraft(state); }
            catch (error) { setAdminBoardingEditorMessage(state, error.message); }
            setAdminBoardingEditorMessage(state, result.reset ? "Cover reset. It's saved when you send the update." : "Cover set ✓ It's saved when you send the update.");
            return;
        }
        const remove = event.target.closest("[data-boarding-remove-photo]");
        if (!remove || state.busy || state.draft.locked) return;
        collectAdminBoardingDraft(state);
        state.draft.photos = state.draft.photos.filter(photo => photo.id !== remove.dataset.boardingRemovePhoto);
        renderAdminBoardingPhotoDrafts(state);
        try { await saveAdminBoardingDraft(state); }
        catch (error) { setAdminBoardingEditorMessage(state, error.message); }
    });
    try {
        dialog.showModal();
        dialog.querySelector("[data-boarding-notes]").focus();
        void loadAdminBoardingUpdateHistory(state);
    } catch (error) {
        dialog.remove();
        for (const url of state.previewUrls) URL.revokeObjectURL(url);
        adminBoardingEditor = null;
        throw error;
    }
}

document.getElementById("admin-day-services")?.addEventListener("click", async event => {
    const button = event.target.closest("[data-boarding-update-visit]");
    if (!button || button.disabled || adminVisitActionBusy) return;
    event.preventDefault();
    adminVisitActionBusy = true;
    button.disabled = true;
    try {
        await openAdminBoardingEditor(button.dataset.boardingUpdateVisit, button.dataset.boardingUpdateDate);
    } catch (error) {
        console.error("Boarding editor error:", error);
        (window.pisNotice || window.alert)(error.message || "Boarding updates could not be opened.");
    } finally {
        adminVisitActionBusy = false;
        if (button.isConnected) button.disabled = false;
    }
});

// ========================================
// BOARDING ACTION CONFIRMATION
// ========================================

function confirmAdminBoardingAction(action, visit, stay) {
    const choices = {
        start: ["Start this boarding stay?", "Confirm that the pet has arrived. This records one arrival for the entire boarding stay.", "Start Boarding", false],
        end: ["End this boarding stay?", "Confirm that the pet has been picked up. This records departure and ends the entire boarding stay.", "End Boarding", true],
        "walk-start": ["Start this boarding walk?", "This starts a separate GPS walk during boarding. Keep this page open while tracking.", "Start Walk", false],
        "walk-finish": ["Finish this boarding walk?", "This stops GPS and saves this walk. The boarding stay will remain active.", "Finish Walk", true],
        "walk-resume": ["Resume GPS on this device?", "Only resume here if this walk is no longer being tracked on another device. Tracking gaps cannot be recreated.", "Resume GPS", false]
    };
    const choice = choices[action];
    if (!choice) throw new Error("Unknown boarding action.");
    const dialog = document.getElementById("admin-visit-action-confirm");
    const title = document.getElementById("admin-visit-confirm-title");
    const context = document.getElementById("admin-visit-confirm-context");
    const message = document.getElementById("admin-visit-confirm-message");
    const cancel = document.getElementById("admin-visit-confirm-cancel");
    const accept = document.getElementById("admin-visit-confirm-accept");
    if (!dialog || !title || !context || !message || !cancel || !accept ||
        typeof dialog.showModal !== "function") {
        throw new Error("The confirmation window could not open. No boarding action was taken.");
    }
    if (dialog.open) return Promise.resolve(false);

    const client = allProfiles.find(item => item.id === visit.client_id);
    title.textContent = choice[0];
    setAdminConfirmContext(context, [
        { kind: "main", text: "Dog Boarding" },
        { text: `${formatAdminConfirmDate(stay.dropoff_date)} → ${formatAdminConfirmDate(stay.pickup_date)}` },
        { kind: "who", text: [client?.full_name || client?.email || "Client",
            formatAdminPetList(getAdminPetsForVisit(visit).map(pet => pet.name))].filter(Boolean).join(" · ") }
    ]);
    message.textContent = choice[1];
    accept.textContent = choice[2];
    dialog.dataset.caution = String(choice[3]);
    dialog.dataset.kind = "boarding";
    dialog.returnValue = "";

    return new Promise((resolve, reject) => {
        function cleanup() {
            cancel.removeEventListener("click", cancelAction);
            accept.removeEventListener("click", acceptAction);
            dialog.removeEventListener("cancel", escapeAction);
            dialog.removeEventListener("close", closed);
        }
        function cancelAction() { dialog.close("cancelled"); }
        function acceptAction() { dialog.close("confirmed"); }
        function escapeAction(event) { event.preventDefault(); cancelAction(); }
        function closed() {
            cleanup();
            resolve(dialog.returnValue === "confirmed");
        }
        cancel.addEventListener("click", cancelAction);
        accept.addEventListener("click", acceptAction);
        dialog.addEventListener("cancel", escapeAction);
        dialog.addEventListener("close", closed);
        try {
            dialog.showModal();
            cancel.focus({ preventScroll: true });
        } catch (error) {
            cleanup();
            reject(error);
        }
    });
}

function checkAdminBoardingWalksSynced(stay) {
    const visits = allVisits.filter(item => item.booking_group_id === stay.booking_group_id);
    const ids = new Set(visits.map(item => Number(item.id)));
    const walks = allVisitWalks.filter(item => ids.has(Number(item.visit_id)));
    for (const visit of visits) {
        const local = loadLocalVisitWalk(visit.id);
        if (local) walks.push(local);
    }
    for (const walk of walks) {
        if (walk.status === "in_progress" || loadPendingWalkFinish(walk.id) ||
            (walk.boarding_stay_id && getAdminBoardingWalkFinish(walk)) ||
            loadPendingWalkGpsQueue(walk.id).length > 0) {
            throw new Error("Finish and sync the boarding walk before ending this stay.");
        }
    }
}

document.getElementById("admin-day-services")?.addEventListener("click", async event => {
    const button = event.target.closest("[data-boarding-action]");
    if (!button || button.disabled || adminVisitActionBusy) return;
    const action = button.dataset.boardingAction;
    if (!["start", "end", "refresh"].includes(action)) return;
    event.preventDefault();
    adminVisitActionBusy = true;
    button.disabled = true;

    try {
        if (!navigator.onLine) throw new Error("Connect to the internet to update boarding status.");
        if (action === "refresh") {
            await loadAdminBoardingStays(true);
            if (adminBoardingState.error) throw adminBoardingState.error;
            return;
        }

        // Finish older reads before saving a new arrival/departure.
        await loadAdminBoardingStays(true);
        if (adminBoardingState.error) throw adminBoardingState.error;
        const visit = allVisits.find(item => Number(item.id) === Number(button.dataset.boardingVisitId));
        if (!visit || !isAdminBoardingService(visit)) throw new Error("Boarding booking not found.");
        const { data: stay, error: prepareError } = await supabaseClient.rpc(
            "admin_prepare_boarding_stay", { p_visit_id: visit.id }
        );
        if (prepareError) throw prepareError;
        if (!stay?.id) throw new Error("Boarding stay could not be loaded.");

        if (action === "start" && stay.status !== "scheduled") {
            throw new Error("This stay is no longer scheduled. It has been updated on your screen.");
        }
        if (action === "end" && stay.status !== "active") {
            throw new Error("This stay is no longer active. It has been updated on your screen.");
        }
        if (action === "end") {
            if (adminBoardingToday() < stay.pickup_date) {
                throw new Error("End Boarding becomes available on the pickup date.");
            }
            checkAdminBoardingWalksSynced(stay);
        }

        if (!await confirmAdminBoardingAction(action, visit, stay)) return;

        const { data: saved, error } = action === "start"
            ? await supabaseClient.rpc("admin_start_boarding", { p_visit_id: visit.id })
            : await supabaseClient.rpc("admin_end_boarding", { p_stay_id: stay.id });
        if (error) throw error;
        if (!saved?.id) throw new Error("Boarding status was not returned. Try again in a moment.");
        adminBoardingState.stays = adminBoardingState.stays.filter(item => item.id !== saved.id);
        adminBoardingState.stays.push(saved);
        adminBoardingState.loaded = true;
        adminBoardingState.error = null;
        saveAdminBoardingStays();
    } catch (error) {
        console.error("Boarding action error:", error);
        void loadAdminBoardingStays(true);   // show the latest status
        (window.pisNotice || window.alert)(error?.message || "Boarding could not be updated. Try again.");
    } finally {
        adminVisitActionBusy = false;
        renderAdminCalendar(false);
        renderAdminDayServices();
    }
});

window.addEventListener("online", () => {
    if (currentUser && allVisits.some(isAdminBoardingService)) void loadAdminBoardingStays(true);
});
window.addEventListener("offline", () => {
    if (currentUser && !activeVisitReportVisitId) renderAdminDayServices();
});
window.addEventListener("focus", () => {
    if (currentUser && activeAdminScreen === "schedule" && allVisits.some(isAdminBoardingService)) {
        void loadAdminBoardingStays(true);
    }
});

// ========================================
// RENDER DAY SERVICES
// ========================================

function renderAdminDayServices() {
    try { return renderAdminDayServicesNow(); }
    finally { try { restoreAdminBoardingRoutes(); } catch (error) { console.warn("Boarding routes:", error); } }
}

function renderAdminDayServicesNow() {

    const heading =
        document.getElementById(
            "admin-selected-date"
        );

    const count =
        document.getElementById(
            "admin-selected-service-count"
        );

    const container =
        document.getElementById(
            "admin-day-services"
        );

    if (
        !heading ||
        !count ||
        !container
    ) {
        return;
    }

    if (!selectedAdminDate) {

        heading.textContent =
            "Select a date";

        count.textContent =
            "0 services";

        container.innerHTML = `
            <p class="empty-upcoming-message">
                Select a date on the calendar to view booked services.
            </p>
        `;

        return;

    }

    heading.textContent =
        formatLongDate(
            selectedAdminDate
        );

    const services =
        getAdminCalendarEntries()
            .filter(
                visit =>
                    visit.visit_date ===
                    selectedAdminDate
            )
            .sort(
                compareAdminVisits
            );

    count.textContent =
        `${services.length} ${
            services.length === 1
                ? "service"
                : "services"
        }`;

    container.innerHTML =
        services.length
            ? services
                .map(
                    visit =>
                        isAdminBoardingService(
                            visit
                        )
                            ? buildAdminBoardingCard(
                                visit
                            )
                            : buildAdminServiceCard(
                                visit
                            )
                )
                .join("")

            : `
                <p class="empty-upcoming-message">
                    No client services booked for this date.
                </p>
            `;

    const cards =
        container.querySelectorAll(
            ":scope > .admin-service-card"
        );

    cards.forEach(
        (
            card,
            index
        ) => {

            const visit =
                services[index];

            if (!visit) {
                return;
            }

            card.dataset.scheduleVisitId =
                String(
                    visit.id
                );

            card.style.scrollMarginTop =
                "180px";

            const client =
                allProfiles.find(
                    profile =>
                        String(profile.id) ===
                        String(visit.client_id)
                );

            if (!client) {
                return;
            }

            const clientSection =
                card.querySelector(
                    ".admin-service-main-grid .admin-service-detail"
                );

            if (!clientSection) {
                return;
            }

            const nameElement =
                clientSection.querySelector(
                    "strong"
                );

            if (nameElement) {

                const nameButton =
                    document.createElement(
                        "button"
                    );

                nameButton.type =
                    "button";

                nameButton.className =
                    "admin-schedule-client-link";

                nameButton.textContent =
                    client.full_name ||
                    client.email ||
                    "Client";

                nameButton.addEventListener(
                    "click",
                    async () => {

                        showAdminAppScreen(
                            "clients"
                        );

                        await openAdminClientHousehold(
                            client.id
                        );

                    }
                );

                nameElement.replaceChildren(
                    nameButton
                );

            }

            const phone =
                String(
                    client.phone ||
                    ""
                ).trim();

            if (!phone) {
                return;
            }

            const phoneElement =
                Array.from(
                    clientSection.querySelectorAll(
                        "small"
                    )
                ).find(
                    element =>
                        element.textContent.trim() ===
                        phone
                );

            if (!phoneElement) {
                return;
            }

            const phoneLink =
                document.createElement(
                    "a"
                );

            phoneLink.className =
                "admin-schedule-phone-link";

            phoneLink.href =
                `tel:${phone.replace(
                    /[^\d+]/g,
                    ""
                )}`;

            phoneLink.textContent =
                phone;

            phoneElement.replaceChildren(
                phoneLink
            );

        }
    );

}

// ========================================

// ========================================
// VISIT CHECK-IN ACTIONS
// ========================================

const adminDayServicesContainer =
    document.getElementById("admin-day-services");

// Blocks repeated action taps while confirming or saving.
let adminVisitActionBusy = false;

const adminVisitConfirmationOptions = {

    "check-in": {
        title: "Start this visit?",
        message:
            "This will check you in and start the visit timer.",
        confirmText: "Start Visit",
        caution: false
    },

    "undo-check-in": {
        title: "Undo this check-in?",
        message:
            "The visit goes back to Not Started and the check-in time is cleared, so you can check in again when you get there.",
        confirmText: "Undo Check-In",
        caution: true
    },

    "start-walk": {
        title: "Start this walk?",
        message:
            "This will start the walk session and attempt to begin GPS tracking.",
        confirmText: "Start Walk",
        caution: false
    },

    "finish-walk": {
        title: "Stop this walk?",
        message:
            "This will stop GPS tracking and save the walk’s duration and distance. Only confirm when the walk is finished.",
        confirmText: "Stop Walk",
        caution: true
    },

    "finish": {
        title: "Finish this visit?",
        message:
            "This will record the completion time and mark the visit complete. Only confirm when you are finished with the visit.",
        confirmText: "Finish Visit",
        caution: true
    },

    "reopen": {
        title: "Reopen this visit?",
        message:
            "This will remove the completion time and return the visit to checked-in or scheduled status. It will not restart a completed walk.",
        confirmText: "Reopen Visit",
        caution: true
    }

};


// ========================================
// SHOW VISIT ACTION CONFIRMATION
// ========================================

// The confirmation popup takes the color of the visit it's about:
// purple Meet & Greet, blue walk, teal drop-in, pink pet sitting, orange boarding.
function adminConfirmKind(visit) {

    try {
        const kind = window.pisVisitKind?.(visit);
        return kind && kind !== "other" ? kind : "";
    } catch {
        return "";
    }

}

// The details box in a confirmation popup is short lines instead of one long sentence:
//   Meet & Greet                      #80
//   11-20-2026 · 3:30 PM
//   Avery Dalfrey · Roxie & Ruby
function setAdminConfirmContext(element, lines) {

    element.replaceChildren();

    for (const line of lines) {

        if (!line || !line.text) {
            continue;
        }

        const row = document.createElement("span");
        row.className = `admin-confirm-line admin-confirm-line-${line.kind || "sub"}`;

        const text = document.createElement("span");
        text.textContent = line.text;
        row.appendChild(text);

        if (line.tag) {
            const tag = document.createElement("small");
            tag.textContent = line.tag;
            row.appendChild(tag);
        }

        element.appendChild(row);

    }

    element.style.display = element.childElementCount ? "" : "none";

}

// "Dog Walking - 30 Minutes" reads "Dog Walking · 30 min"
function formatAdminConfirmService(visit) {

    return String(visit.service_name || visit.service_type || "Visit")
        .replace(/\s+-\s+/g, " · ")
        .replace(/(\d+)\s*Minutes?/i, "$1 min")
        .replace(/Pet Sitting\s*·\s*[^·]*?Sit\s*·\s*(\d+)\s*Hours?/i, "Pet Sitting · $1 hrs")
        .replace(/(\d+)\s*Hours?/i, "$1 hrs");

}

// dates read month-day-year: 2026-11-20 shows as 11-20-2026
function formatAdminConfirmDate(date) {

    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ""));

    return match
        ? `${match[2]}-${match[3]}-${match[1]}`
        : String(date || "");

}

// "Roxie & Ruby", "Roxie, Ruby & Max"
function formatAdminPetList(names) {

    const list = names.filter(Boolean);

    return list.length > 1
        ? `${list.slice(0, -1).join(", ")} & ${list[list.length - 1]}`
        : list[0] || "";

}

function confirmAdminVisitAction(action, visitId) {

    const options = adminVisitConfirmationOptions[action];

    // Sync and GPS recovery actions continue normally.
    if (!options) {
        return Promise.resolve(true);
    }

    const dialog =
        document.getElementById("admin-visit-action-confirm");

    const title =
        document.getElementById("admin-visit-confirm-title");

    const context =
        document.getElementById("admin-visit-confirm-context");

    const message =
        document.getElementById("admin-visit-confirm-message");

    const cancelButton =
        document.getElementById("admin-visit-confirm-cancel");

    const confirmButton =
        document.getElementById("admin-visit-confirm-accept");

    if (
        !dialog ||
        !title ||
        !context ||
        !message ||
        !cancelButton ||
        !confirmButton ||
        typeof dialog.showModal !== "function"
    ) {
        throw new Error(
            "The confirmation window could not open. Refresh the page and try again. No action was taken."
        );
    }

    if (dialog.open) {
        return Promise.resolve(false);
    }

    const visit = allVisits.find(
        item => Number(item.id) === Number(visitId)
    );

    if (!visit) {
        throw new Error("Visit not found. Refresh and try again.");
    }

    title.textContent = options.title;

    const confirmClient =
        allProfiles.find(item => item.id === visit.client_id);

    setAdminConfirmContext(context, [
        {
            kind: "main",
            text: formatAdminConfirmService(visit),
            tag: `#${visitId}`
        },
        {
            text: [
                formatAdminConfirmDate(visit.visit_date),
                visit.time_window
            ].filter(Boolean).join(" · ")
        },
        {
            kind: "who",
            text: [
                confirmClient?.full_name || confirmClient?.email,
                formatAdminPetList(getAdminPetsForVisit(visit).map(pet => pet.name))
            ].filter(Boolean).join(" · ")
        }
    ]);

    message.textContent = options.message;
    confirmButton.textContent = options.confirmText;

    dialog.dataset.caution = String(options.caution);
    dialog.dataset.kind = adminConfirmKind(visit);
    dialog.returnValue = "";

    return new Promise((resolve, reject) => {

        function cleanup() {
            cancelButton.removeEventListener("click", cancel);
            confirmButton.removeEventListener("click", confirm);
            dialog.removeEventListener("cancel", handleEscape);
            dialog.removeEventListener("close", handleClose);
        }

        function cancel() {
            dialog.close("cancelled");
        }

        function confirm() {
            dialog.close("confirmed");
        }

        function handleEscape(event) {
            event.preventDefault();
            cancel();
        }

        function handleClose() {
            const confirmed =
                dialog.returnValue === "confirmed";

            cleanup();
            resolve(confirmed);
        }

        cancelButton.addEventListener("click", cancel);
        confirmButton.addEventListener("click", confirm);
        dialog.addEventListener("cancel", handleEscape);
        dialog.addEventListener("close", handleClose);

        try {

            dialog.showModal();

            // Enter initially activates Cancel, not Confirm.
            cancelButton.focus({ preventScroll: true });

        } catch (error) {

            cleanup();
            reject(error);

        }

    });

}


// ========================================
// HANDLE VISIT ACTION BUTTONS
// ========================================

adminDayServicesContainer?.addEventListener(
    "click",
    async event => {

        const actionButton =
            event.target.closest("[data-visit-action]");

        if (
            !actionButton ||
            actionButton.disabled ||
            adminVisitActionBusy
        ) {
            return;
        }

        const visitId =
            Number(actionButton.dataset.visitId);

        const action =
            actionButton.dataset.visitAction;

        const supportedActions = [
            "check-in",
            "undo-check-in",
            "start-walk",
            "resume-walk-gps",
            "sync-walk",
            "finish-walk",
            "finish",
            "sync-visit",
            "reopen"
        ];

        if (
            !visitId ||
            !supportedActions.includes(action)
        ) {
            return;
        }

        event.preventDefault();

        // Retry Sync only waits on the network, so it never locks the
        // other buttons (like Finish Visit) while it runs.
        const locksOtherButtons =
            !["sync-walk", "sync-visit"].includes(action);

        if (locksOtherButtons) {
            adminVisitActionBusy = true;
        }

        actionButton.disabled = true;

        const originalText = actionButton.textContent;

        try {

            // This phone may have an old copy. While "Start this visit?" is
            // up, look at the server: if the visit is already checked in,
            // the question closes and the phone shows the real check-in.
            let alreadyCheckedIn = false;

            const lookAtServer =
                action === "check-in" ? showAdminVisitAlreadyCheckedIn
                : action === "finish" ? showAdminVisitAlreadyFinished
                : null;

            if (lookAtServer) {
                void lookAtServer(visitId).then(shown => {
                    if (!shown) {
                        return;
                    }
                    alreadyCheckedIn = true;
                    const question =
                        document.getElementById("admin-visit-action-confirm");
                    if (question?.open) {
                        question.close("already");
                    }
                });
            }

            const confirmed =
                await confirmAdminVisitAction(action, visitId);

            if (!confirmed || alreadyCheckedIn) {
                return;
            }

            if (action === "check-in") {

                actionButton.textContent = "Checking In...";

                await checkInVisit(visitId);

            } else if (action === "undo-check-in") {

                actionButton.textContent = "Undoing...";

                await undoVisitCheckIn(visitId);

            } else if (action === "start-walk") {

                actionButton.textContent = "Starting Walk...";

                await startVisitWalk(visitId);

            } else if (action === "resume-walk-gps") {

                actionButton.textContent = "Starting GPS...";

                const walk = getVisitWalk(visitId);

                if (!walk) {
                    throw new Error("Walk session not found.");
                }

                await startWalkGpsTracking(walk);

                renderAdminDayServices();
                startWalkUiTimer();

            } else if (action === "sync-walk") {

                actionButton.textContent = "Syncing...";

                await retryPendingWalkSync(visitId);

            } else if (action === "finish-walk") {

                actionButton.textContent = "Saving Walk...";

                await finishVisitWalk(visitId);

            } else if (action === "finish") {

                actionButton.textContent = "Saving Visit...";

                await finishVisit(visitId);

            } else if (action === "sync-visit") {

                actionButton.textContent = "Syncing...";

                await retryPendingVisitSync(visitId);

            } else if (action === "reopen") {

                actionButton.textContent = "Reopening...";

                await reopenVisit(visitId);

            }

        } catch (error) {

            console.error(
                "Visit status update error:",
                error
            );

            (window.pisNotice || window.alert)(
                error?.message ||
                "We couldn't update this visit. Please try again."
            );

        } finally {

            if (locksOtherButtons) {
                adminVisitActionBusy = false;
            }

            // The action may have already rebuilt the card.
            if (actionButton.isConnected) {

                actionButton.disabled = false;
                actionButton.textContent = originalText;

            }

        }

    }
);

// ========================================
// VISIT REPORT ACTIONS
// ========================================

adminDayServicesContainer
    ?.addEventListener(
        "click",
        async event => {


                        const coverButton =
                event.target.closest(
                    "[data-adjust-visit-cover]"
                );

            if (coverButton) {
                await adjustAdminVisitReportCover(Number(coverButton.dataset.adjustVisitCover));
                return;
            }

            const deleteMediaButton =
                event.target.closest(
                    "[data-delete-visit-report-media]"
                );


            if (
                deleteMediaButton
            ) {


                const mediaId =
                    Number(
                        deleteMediaButton.dataset
                            .deleteVisitReportMedia
                    );


                if (
                    !mediaId
                ) {

                    return;

                }


                await deleteAdminVisitReportMedia(
                    mediaId,
                    deleteMediaButton
                );


                return;

            }


            const previewButton =
                event.target.closest(
                    "[data-admin-client-report-view]"
                );


            if (
                previewButton
            ) {


                const visitId =
                    Number(
                        previewButton.dataset
                            .adminClientReportView
                    );


                if (
                    !visitId
                ) {

                    return;

                }


                await openAdminClientVisitReportPreview(
                    visitId
                );


                return;

            }


            const openButton =
                event.target.closest(
                    "[data-visit-report-open]"
                );


            if (
                openButton
            ) {


                const visitId =
                    Number(
                        openButton.dataset
                            .visitReportOpen
                    );


                if (
                    !visitId
                ) {

                    return;

                }


                await openAdminVisitReport(
                    visitId
                );


                return;

            }


            const closeButton =
                event.target.closest(
                    "[data-visit-report-close]"
                );


            if (
                closeButton
            ) {


                closeAdminVisitReport();


                return;

            }

        }
    );


adminDayServicesContainer
    ?.addEventListener(
        "change",
        event => {


            const photosInput =
                event.target.closest(
                    "[data-visit-report-photos]"
                );


            if (
                photosInput
            ) {


                handleVisitReportPhotos(
                    photosInput
                );


                return;

            }

        }
    );


adminDayServicesContainer
    ?.addEventListener(
        "submit",
        async event => {


            const form =
                event.target.closest(
                    "[data-visit-report-form]"
                );


            if (
                !form
            ) {

                return;

            }


            event.preventDefault();


            await saveAdminVisitReport(
                form
            );

        }
    );

// ========================================
// CHECK IN VISIT
// ========================================

function getPendingVisitCheckInStorageKey(
    visitId
) {

    return `paws-in-stride-visit-check-in-${visitId}`;

}


function loadPendingVisitCheckIn(
    visitId
) {


    try {


        const stored =
            localStorage.getItem(
                getPendingVisitCheckInStorageKey(
                    visitId
                )
            );


        if (
            !stored
        ) {

            return null;

        }


        return JSON.parse(
            stored
        );


    } catch (
        error
    ) {


        console.warn(
            "Could not load pending visit check-in:",
            error
        );


        return null;

    }

}


function savePendingVisitCheckIn(
    visitId,
    checkInData
) {


    try {


        localStorage.setItem(
            getPendingVisitCheckInStorageKey(
                visitId
            ),
            JSON.stringify(
                checkInData
            )
        );


    } catch (
        error
    ) {


        console.warn(
            "Could not save pending visit check-in:",
            error
        );

    }

}


function clearPendingVisitCheckIn(
    visitId
) {


    try {


        localStorage.removeItem(
            getPendingVisitCheckInStorageKey(
                visitId
            )
        );


    } catch (
        error
    ) {


        console.warn(
            "Could not clear pending visit check-in:",
            error
        );

    }

}


// ========================================
// ALREADY CHECKED IN ON THE SERVER
// ========================================
// A phone can have an old copy of a visit (a team member's phone,
// for example, after a refresh that came back late). Before starting
// a visit again, look at the server: if it is already checked in,
// show that, and never replace an earlier check-in time.
// ========================================

async function fetchAdminVisitFromServer(
    visitId,
    waitMs
) {

    const {
        data,
        error
    } = await withWalkNetworkTimeout(
        supabaseClient
            .from("visits")
            .select("*")
            .eq("id", visitId)
            .maybeSingle(),
        waitMs
    );

    if (error) {
        throw error;
    }

    return data || null;

}


function isAdminVisitAlreadyStarted(
    visit
) {

    return Boolean(visit?.checked_in_at) &&
        !visit.completed_at &&
        String(visit.status || "").toLowerCase() !== "cancelled";

}


function adminCheckInClock(
    value
) {

    return new Date(value).toLocaleTimeString("en-US", {
        timeZone: "America/Chicago",
        hour: "numeric",
        minute: "2-digit"
    });

}


// true when the visit was already checked in (shown, nothing else to do)
async function showAdminVisitAlreadyCheckedIn(
    visitId
) {

    if (
        navigator.onLine === false ||
        loadPendingVisitCheckIn(visitId) ||
        loadPendingVisitFinish(visitId)
    ) {
        return false;
    }

    let onServer = null;

    try {
        onServer = await fetchAdminVisitFromServer(visitId, 4000);
    } catch (error) {
        return false;     // no answer: check in as usual (it uploads when it can)
    }

    if (
        !isAdminVisitAlreadyStarted(onServer) ||
        loadPendingVisitCheckIn(visitId)      // Start Visit was tapped meanwhile: the upload keeps the earlier time
    ) {
        return false;
    }

    replaceAdminVisit(onServer);
    renderAdminCalendar();
    renderAdminDayServices();

    window.pisNotice?.(
        `Already checked in at ${adminCheckInClock(onServer.checked_in_at)}. The visit timer is running.`,
        "info"
    );

    return true;

}


function isAdminVisitAlreadyFinished(
    visit
) {

    return String(visit?.status || "").toLowerCase() === "completed" &&
        Boolean(visit.completed_at);

}


// the earlier of two times (either may be missing)
function earlierAdminTime(
    first,
    second
) {

    if (!first) {
        return second || null;
    }

    if (!second) {
        return first;
    }

    return Date.parse(first) <= Date.parse(second)
        ? first
        : second;

}


// true when the visit was already finished (shown, nothing else to do)
async function showAdminVisitAlreadyFinished(
    visitId
) {

    if (
        navigator.onLine === false ||
        loadPendingVisitCheckIn(visitId) ||
        loadPendingVisitFinish(visitId)
    ) {
        return false;
    }

    let onServer = null;

    try {
        onServer = await fetchAdminVisitFromServer(visitId, 4000);
    } catch (error) {
        return false;     // no answer: finish as usual (the upload keeps the earlier time)
    }

    if (
        !isAdminVisitAlreadyFinished(onServer) ||
        loadPendingVisitFinish(visitId)       // Finish Visit was tapped meanwhile: the upload keeps the earlier time
    ) {
        return false;
    }

    replaceAdminVisit(onServer);
    renderAdminCalendar();
    renderAdminDayServices();

    window.pisNotice?.(
        `Already finished at ${adminCheckInClock(onServer.completed_at)}.`,
        "info"
    );

    return true;

}


// The copy a reopened app shows first (fast start) is kept current after
// every check-in, finish and refresh. Before, it was only saved on a full
// load, so a phone reopened during a visit could show it as not started.
var adminSavedVisitsTimer =
    null;

function keepAdminSavedVisitsCurrent() {

    clearTimeout(adminSavedVisitsTimer);

    adminSavedVisitsTimer = setTimeout(() => {

        try {

            const key =
                "paws-in-stride-admin-offline-data";

            const saved =
                JSON.parse(localStorage.getItem(key) || "null");

            if (
                !saved ||
                !Array.isArray(saved.visits) ||
                !Array.isArray(allVisits) ||
                !allVisits.length
            ) {
                return;
            }

            saved.visits = allVisits;
            localStorage.setItem(key, JSON.stringify(saved));

        } catch (error) {
            console.warn("Saved copy not updated:", error);
        }

    }, 1000);

}


async function syncPendingVisitCheckIn(
    visitId,
    shouldRender = true
) {


    const pendingCheckIn =
        loadPendingVisitCheckIn(
            visitId
        );


    if (
        !pendingCheckIn
    ) {
        return false;
    }

    // If the visit was also finished on this phone, the finish upload
    // sends the check-in too. Sending the check-in after it would
    // reopen the visit.
    if (
        loadPendingVisitFinish(
            visitId
        )
    ) {
        return false;
    }


    try {


        // Already checked in earlier on the server (this phone had an old
        // copy): keep that first check-in time.
        const onServer =
            await fetchAdminVisitFromServer(visitId, 20000);

        if (
            isAdminVisitAlreadyStarted(onServer) &&
            Date.parse(onServer.checked_in_at) <
                Date.parse(pendingCheckIn.checked_in_at)
        ) {

            replaceAdminVisit(onServer);
            clearPendingVisitCheckIn(visitId);

            if (shouldRender) {
                renderAdminCalendar();
                renderAdminDayServices();
            }

            window.pisNotice?.(
                `Already checked in at ${adminCheckInClock(onServer.checked_in_at)}, so that time was kept.`,
                "info"
            );

            return true;

        }


        const {
            data,
            error
        } = await withWalkNetworkTimeout(
                supabaseClient
                    .from("visits")
                    .update({
                        status:
                            "checked_in",

                    checked_in_at:
                        pendingCheckIn
                            .checked_in_at,

                    completed_at:
                        null

                })
                .eq("id", visitId)
                    .select("*")
                    .single(),
                20000
            );

        if (error) {
            throw error;
        }


        replaceAdminVisit(
            data
        );


        clearPendingVisitCheckIn(
            visitId
        );


        if (
            shouldRender
        ) {


            renderAdminCalendar();


            renderAdminDayServices();

        }


        return true;


    } catch (
        error
    ) {


        if (
            isWalkNetworkError(
                error
            )
        ) {


            console.log(
                "Visit check-in saved locally and is waiting to sync."
            );


            if (
                shouldRender
            ) {

                renderAdminDayServices();

            }


            return false;

        }


        throw error;

    }

}


async function syncAllPendingVisitCheckIns(
    shouldRender = true
) {


    if (
        !navigator.onLine
    ) {

        return;

    }


    let changed =
        false;


    for (
        const visit
        of
        allVisits
    ) {


        const pendingCheckIn =
            loadPendingVisitCheckIn(
                visit.id
            );


        if (
            !pendingCheckIn
        ) {

            continue;

        }


        const synced =
            await syncPendingVisitCheckIn(
                visit.id,
                false
            );


        if (
            synced
        ) {

            changed =
                true;

        }

    }


    if (
        changed &&
        shouldRender
    ) {


        renderAdminCalendar();


        renderAdminDayServices();

    }

}


async function retryPendingVisitCheckInSync(
    visitId
) {


    const pendingCheckIn =
        loadPendingVisitCheckIn(
            visitId
        );


    if (
        !pendingCheckIn
    ) {

        renderAdminDayServices();

        return;

    }

    await waitForSync(
        syncPendingVisitCheckIn(
            visitId
        )
    );

}


// ========================================
// FUTURE VISITS
// ========================================

function isFutureVisitDate(
    visitDate
) {
    const date =
        String(visitDate || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        date > getLocalDateString();
}

function formatVisitDayName(
    visitDate
) {
    try {
        return parseLocalDate(
            String(visitDate).slice(0, 10)
        ).toLocaleDateString(
            "en-US",
            { weekday: "long", month: "short", day: "numeric" }
        );
    } catch (error) {
        return String(visitDate || "");
    }
}

// ========================================
// UNDO CHECK-IN
// ========================================
// For a visit started by mistake (wrong client, wrong day). The visit
// goes back to Not Started with no check-in time, so it can be checked
// in for real later. Only before a walk has been started on it.
// ========================================

async function undoVisitCheckIn(
    visitId
) {

    const visit =
        allVisits.find(
            item =>
                Number(item.id) ===
                Number(visitId)
        );

    if (!visit) {
        throw new Error(
            "Visit not found."
        );
    }

    if (
        getVisitProgressInfo(visit).state !== "checked_in" ||
        loadPendingVisitFinish(visit.id)
    ) {
        throw new Error(
            "Only a visit that’s in progress can be undone. For a finished visit, use Reopen Visit."
        );
    }

    if (
        getVisitWalk(visit.id) ||
        loadLocalVisitWalk(visit.id) ||
        (activeWalkGpsTracker && Number(activeWalkGpsTracker.visitId) === Number(visit.id))
    ) {
        throw new Error(
            "A walk was already started on this visit, so the check-in can’t be undone."
        );
    }

    const wasOnlyOnPhone =
        Boolean(
            loadPendingVisitCheckIn(
                visit.id
            )
        );

    // Checked in with no service and never uploaded: just undo it here.
    if (wasOnlyOnPhone) {

        clearPendingVisitCheckIn(
            visit.id
        );

    }

    if (
        wasOnlyOnPhone &&
        navigator.onLine === false
    ) {

        replaceAdminVisit({
            ...visit,
            status: "scheduled",
            checked_in_at: null,
            completed_at: null
        });

    } else {

        let result;

        try {

            result =
                await withWalkNetworkTimeout(
                    supabaseClient
                        .from("visits")
                        .update({
                            status: "scheduled",
                            checked_in_at: null,
                            completed_at: null
                        })
                        .eq("id", visit.id)
                        .select("*")
                        .single(),
                    20000
                );

        } catch (error) {

            result = { error };

        }

        if (result.error) {

            if (wasOnlyOnPhone) {

                // It never reached the server, so undoing it here is enough.
                replaceAdminVisit({
                    ...visit,
                    status: "scheduled",
                    checked_in_at: null,
                    completed_at: null
                });

            } else if (isWalkNetworkError(result.error)) {

                throw new Error(
                    "No service right now. Undo Check-In needs a connection, so try again in a moment."
                );

            } else {

                throw result.error;

            }

        } else {

            replaceAdminVisit(
                result.data
            );

        }

    }

    renderAdminCalendar();
    renderAdminDayServices();

}

async function checkInVisit(
    visitId
) {


    const visit =
        allVisits.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    visitId
                )
        );


    if (
        !visit
    ) {
        throw new Error(
            "Visit not found."
        );
    }

    // A visit can only be started on its day (or after, if you forgot).
    if (
        isFutureVisitDate(
            visit.visit_date
        )
    ) {
        throw new Error(
            `This visit is for ${formatVisitDayName(visit.visit_date)}. You can check in that day.`
        );
    }


    const existingPendingCheckIn =
        loadPendingVisitCheckIn(
            visitId
        );


    if (
        existingPendingCheckIn
    ) {


        await retryPendingVisitCheckInSync(
            visitId
        );


        return;

    }


    const checkedInAt =
        new Date()
            .toISOString();


    const pendingCheckIn = {

        checked_in_at:
            checkedInAt,

        saved_at:
            new Date()
                .toISOString()

    };


    savePendingVisitCheckIn(
        visitId,
        pendingCheckIn
    );


    replaceAdminVisit({

        ...visit,

        status:
            "checked_in",

        checked_in_at:
            checkedInAt,

        completed_at:
            null

    });


    renderAdminCalendar();

    renderAdminDayServices();

    // Upload in the background so the buttons are ready right away.
    syncInBackground(
        () => syncPendingVisitCheckIn(visitId)
    );
}

// ========================================
// WALK GPS DISTANCE
// ========================================

function getGpsDistanceMeters(
    firstPoint,
    secondPoint
) {


    const earthRadius =
        6371000;


    const toRadians =
        degrees =>
            degrees *
            (
                Math.PI /
                180
            );


    const latitude1 =
        toRadians(
            firstPoint.latitude
        );


    const latitude2 =
        toRadians(
            secondPoint.latitude
        );


    const deltaLatitude =
        toRadians(
            secondPoint.latitude -
            firstPoint.latitude
        );


    const deltaLongitude =
        toRadians(
            secondPoint.longitude -
            firstPoint.longitude
        );


    const a =
        Math.sin(
            deltaLatitude /
            2
        ) ** 2 +
        Math.cos(
            latitude1
        ) *
        Math.cos(
            latitude2
        ) *
        Math.sin(
            deltaLongitude /
            2
        ) ** 2;


    return (
        earthRadius *
        2 *
        Math.atan2(
            Math.sqrt(
                a
            ),
            Math.sqrt(
                1 -
                a
            )
        )
    );

}


// ========================================
// WALK GPS QUEUE STORAGE KEY
// ========================================

function getWalkGpsQueueStorageKey(
    walkId
) {


    return (
        `paws-in-stride-walk-gps-${walkId}`
    );

}


// ========================================
// LOAD WALK GPS QUEUE
// ========================================

function loadPendingWalkGpsQueue(
    walkId
) {


    try {


        const value =
            localStorage.getItem(
                getWalkGpsQueueStorageKey(
                    walkId
                )
            );


        if (
            !value
        ) {

            return [];

        }


        const parsed =
            JSON.parse(
                value
            );


        return Array.isArray(
            parsed
        )

            ? parsed

            : [];


    } catch (
        error
    ) {


        console.warn(
            "Unable to load pending GPS queue:",
            error
        );


        return [];

    }

}


// ========================================
// SAVE WALK GPS QUEUE
// ========================================

function savePendingWalkGpsQueue(
    walkId,
    queue
) {


    try {


        const key =
            getWalkGpsQueueStorageKey(
                walkId
            );


        if (
            queue.length ===
            0
        ) {


            localStorage.removeItem(
                key
            );


            return;

        }


        localStorage.setItem(

            key,

            JSON.stringify(
                queue
            )

        );


    } catch (
        error
    ) {


        console.warn(
            "Unable to save pending GPS queue:",
            error
        );

    }

}


// ========================================
// UPDATE WALK IN LOCAL STATE
// ========================================

function replaceAdminVisitWalk(
    updatedWalk
) {


    const existingIndex =
        allVisitWalks.findIndex(

            walk =>

                Number(
                    walk.id
                ) ===
                Number(
                    updatedWalk.id
                )

        );


    if (
        existingIndex ===
        -1
    ) {


        allVisitWalks.push(
            updatedWalk
        );


    } else {


        allVisitWalks[
            existingIndex
        ] =
            updatedWalk;

    }

}


// ========================================
// UPDATE LOCAL WALK TOTALS
// ========================================

function updateLocalWalkTotals(
    walkId,
    distanceMeters,
    pointCount
) {


    const walk =
        allVisitWalks.find(

            item =>

                Number(
                    item.id
                ) ===
                Number(
                    walkId
                )

        );


    if (
        !walk
    ) {

        return;

    }


    walk.distance_meters =
        distanceMeters;


    walk.point_count =
        pointCount;


    // ========================================
    // PERSIST LOCAL WALK PROGRESS
    // ========================================
    //
    // Local-only walks must keep their latest
    // distance and GPS point totals on disk so
    // a PWA kill/reload can restore the walk
    // exactly where it left off.
    // ========================================

    if (
        walk.local_only ===
        true
    ) {

        saveLocalVisitWalk(
            walk
        );

    }

}

// ========================================
// IS WALK GPS ACTIVE
// ========================================

function isWalkGpsTracking(
    walkId
) {


    return Boolean(

        activeWalkGpsTracker &&

        Number(
            activeWalkGpsTracker.walkId
        ) ===
        Number(
            walkId
        ) &&

        activeWalkGpsTracker.watchId !==
        null

    );

}


// ========================================
// UPDATE WALK LIVE UI
// ========================================

function updateWalkLiveUi() {


    const tracker =
        activeWalkGpsTracker;


    if (
        !tracker
    ) {

        return;

    }


    const durationElement =
        document.getElementById(
            `admin-walk-duration-${tracker.visitId}`
        );


    const distanceElement =
        document.getElementById(
            `admin-walk-distance-${tracker.visitId}`
        );


    const pointsElement =
        document.getElementById(
            `admin-walk-points-${tracker.visitId}`
        );


    const elapsedSeconds =
        Math.max(

            0,

            Math.floor(

                (
                    Date.now() -
                    tracker.startedAt
                ) /
                1000

            )

        );


    if (
        durationElement
    ) {


        durationElement.textContent =
            formatWalkDuration(
                elapsedSeconds
            );

    }


    if (
        distanceElement
    ) {


        distanceElement.textContent =
            `${
                (
                    tracker.distanceMeters /
                    1609.344
                ).toFixed(
                    2
                )
            } mi`;

    }


    if (
        pointsElement
    ) {


        pointsElement.textContent =
            `${tracker.pointCount} GPS ${
                tracker.pointCount ===
                1

                    ? "point"

                    : "points"
            }`;

    }

}


// ========================================
// WALK UI TIMER
// ========================================

function startWalkUiTimer() {


    if (
        activeWalkUiTimer
    ) {


        clearInterval(
            activeWalkUiTimer
        );

    }


    updateWalkLiveUi();


    activeWalkUiTimer =
        setInterval(

            updateWalkLiveUi,

            1000

        );

}


// ========================================
// STOP WALK UI TIMER
// ========================================

function stopWalkUiTimer() {


    if (
        !activeWalkUiTimer
    ) {

        return;

    }


    clearInterval(
        activeWalkUiTimer
    );


    activeWalkUiTimer =
        null;

}


// ========================================
// PERSIST WALK GPS POINT
// ========================================

// ========================================
// UPLOAD GPS POINTS IN BATCHES
// ========================================
// One request saves up to WALK_GPS_BATCH_SIZE points, then the walk's
// totals are updated once, instead of 2 requests for every point.
// If some points were already saved (an earlier upload timed out after
// reaching the server), it falls back to one at a time and skips those.
// ========================================

var WALK_GPS_BATCH_SIZE =
    50;

async function persistWalkGpsBatch(
    tracker,
    points
) {

    const rows =
        points.map(
            ({
                distance_meters_total,
                point_count_total,
                ...row
            }) => row
        );

    const {
        error: batchError
    } =
        await supabaseClient
            .from(
                "visit_walk_points"
            )
            .insert(
                rows
            );

    if (
        batchError
    ) {

        if (
            batchError.code !==
            "23505"
        ) {
            throw batchError;
        }

        for (const row of rows) {

            const {
                error: rowError
            } =
                await supabaseClient
                    .from(
                        "visit_walk_points"
                    )
                    .insert(
                        row
                    );

            if (
                rowError &&
                rowError.code !==
                "23505"
            ) {
                throw rowError;
            }

        }

    }

    const last =
        points[
            points.length - 1
        ];

    const {
        data: updatedWalk,
        error: walkUpdateError
    } =
        await supabaseClient
            .from(
                "visit_walks"
            )
            .update({
                distance_meters:
                    last.distance_meters_total,
                point_count:
                    last.point_count_total,
                updated_at:
                    new Date()
                        .toISOString()
            })
            .eq(
                "id",
                tracker.walkId
            )
            .select("*")
            .single();

    if (
        walkUpdateError
    ) {
        throw walkUpdateError;
    }

    replaceAdminVisitWalk(
        updatedWalk
    );

}

async function persistWalkGpsPoint(
    tracker,
    queuedPoint
) {


    const {

        distance_meters_total,
        point_count_total,
        ...pointPayload

    } =
        queuedPoint;


    const {

        error: pointError

    } =
        await supabaseClient
            .from(
                "visit_walk_points"
            )
            .insert(
                pointPayload
            );


    if (
        pointError &&
        pointError.code !==
        "23505"
    ) {

        throw pointError;

    }


    const {

        data: updatedWalk,

        error: walkUpdateError

    } =
        await supabaseClient
            .from(
                "visit_walks"
            )
            .update({

                distance_meters:
                    distance_meters_total,

                point_count:
                    point_count_total,

                updated_at:
                    new Date()
                        .toISOString()

            })
            .eq(
                "id",
                tracker.walkId
            )
            .select("*")
            .single();


    if (
        walkUpdateError
    ) {

        throw walkUpdateError;

    }


    replaceAdminVisitWalk(
        updatedWalk
    );

}


// ========================================
// FLUSH WALK GPS QUEUE
// ========================================

async function flushWalkGpsQueue(
    tracker
) {

    // Finishing a walk saves on the phone first; uploads come after.
    if (
        walkFinishFlushHold > 0 ||
        navigator.onLine === false
    ) {
        return;
    }

    if (
        tracker.flushPromise
    ) {
        return tracker.flushPromise;
    }


    tracker.flushPromise =
        (

            async () => {


                while (
                    tracker.pendingQueue.length >
                    0 &&
                    walkFinishFlushHold === 0
                ) {

                    const batch =
                        tracker.pendingQueue.slice(
                            0,
                            WALK_GPS_BATCH_SIZE
                        );

                    try {

                        await withWalkNetworkTimeout(
                            persistWalkGpsBatch(
                                tracker,
                                batch
                            ),
                            20000
                        );

                        const sent =
                            new Set(
                                batch.map(
                                    point => point.sequence_number
                                )
                            );

                        tracker.pendingQueue =
                            tracker.pendingQueue.filter(
                                point => !sent.has(point.sequence_number)
                            );


                        savePendingWalkGpsQueue(
                            tracker.walkId,
                            tracker.pendingQueue
                        );


                        tracker.lastSyncError =
                            null;


                    } catch (
                        error
                    ) {


                        tracker.lastSyncError =
                            error;


                        console.warn(
                            "GPS point waiting to sync:",
                            error
                        );


                        break;

                    }

                }

            }

        )();


    try {


        await tracker.flushPromise;


    } finally {


        tracker.flushPromise =
            null;

    }

}


// ========================================
// HANDLE GPS POSITION
// ========================================

function handleWalkGpsPosition(
    position,
    tracker
) {


    if (
        activeWalkGpsTracker !==
        tracker
    ) {

        return;

    }


    const accuracy =
        Number(
            position.coords
                .accuracy
        );


    if (
        !Number.isFinite(
            accuracy
        ) ||
        accuracy >
        WALK_GPS_MAX_ACCURACY_METERS
    ) {


        console.log(
            "GPS point ignored for low accuracy:",
            accuracy
        );


        return;

    }


    const point = {

        latitude:
            Number(
                position.coords
                    .latitude
            ),

        longitude:
            Number(
                position.coords
                    .longitude
            ),

        accuracy:
            accuracy,

        altitude:
            Number.isFinite(
                position.coords
                    .altitude
            )

                ? Number(
                    position.coords
                        .altitude
                )

                : null,

        speed:
            Number.isFinite(
                position.coords
                    .speed
            )

                ? Number(
                    position.coords
                        .speed
                )

                : null,

        heading:
            Number.isFinite(
                position.coords
                    .heading
            )

                ? Number(
                    position.coords
                        .heading
                )

                : null,

        timestamp:
            Number(
                position.timestamp ||
                Date.now()
            )

    };


    let segmentMeters =
        0;


    if (
        tracker.lastAcceptedPoint
    ) {


        segmentMeters =
            getGpsDistanceMeters(
                tracker.lastAcceptedPoint,
                point
            );


        const elapsedSeconds =
            Math.max(

                0.001,

                (
                    point.timestamp -
                    tracker.lastAcceptedPoint
                        .timestamp
                ) /
                1000

            );


        const calculatedSpeed =
            segmentMeters /
            elapsedSeconds;


        const dynamicMinimumDistance =
            Math.max(

                WALK_GPS_MIN_SEGMENT_METERS,

                Math.min(

                    8,

                    Math.max(
                        accuracy,
                        tracker.lastAcceptedPoint
                            .accuracy ||
                        0
                    ) *
                    0.35

                )

            );


        if (
            segmentMeters <
            dynamicMinimumDistance
        ) {

            return;

        }


        if (
            calculatedSpeed >
            WALK_GPS_MAX_SPEED_MPS
        ) {


            console.log(
                "GPS point ignored for unrealistic walking speed:",
                calculatedSpeed
            );


            return;

        }

    }


    const nextDistance =
        tracker.distanceMeters +
        segmentMeters;


    const nextPointCount =
        tracker.pointCount +
        1;


    const sequenceNumber =
        tracker.nextSequence;


    tracker.nextSequence++;


    tracker.distanceMeters =
        nextDistance;


    tracker.pointCount =
        nextPointCount;


    tracker.lastAcceptedPoint =
        point;


    const queuedPoint = {

        walk_id:
            tracker.walkId,

        sequence_number:
            sequenceNumber,

        recorded_at:
            new Date(
                point.timestamp
            )
                .toISOString(),

        latitude:
            point.latitude,

        longitude:
            point.longitude,

        accuracy_meters:
            point.accuracy,

        altitude_meters:
            point.altitude,

        speed_mps:
            point.speed,

        heading_degrees:
            point.heading,

        distance_meters_total:
            Number(
                nextDistance.toFixed(
                    2
                )
            ),

        point_count_total:
            nextPointCount

    };


    tracker.pendingQueue.push(
        queuedPoint
    );


    savePendingWalkGpsQueue(
        tracker.walkId,
        tracker.pendingQueue
    );


    updateLocalWalkTotals(
        tracker.walkId,
        nextDistance,
        nextPointCount
    );


    updateWalkLiveUi();


    // ========================================
    // ONLY UPLOAD SERVER-BACKED WALKS
    // ========================================

    if (
        !tracker.localOnly
    ) {

        flushWalkGpsQueue(
            tracker
        );

    }

}


// ========================================
// WALK GPS ERROR
// ========================================

function handleWalkGpsError(
    error,
    tracker
) {


    console.warn(
        "Walk GPS error:",
        error
    );


    if (
        error?.code ===
        1 &&
        !tracker.permissionErrorShown
    ) {


        tracker.permissionErrorShown =
            true;


        (window.pisNotice || window.alert)(
            "Location permission is required to track this walk. Please allow precise location access for Paws in Stride."
        );

    }

}


// ========================================
// START WALK GPS TRACKING
// ========================================

async function startWalkGpsTracking(
    walk
) {


    if (
        !navigator.geolocation
    ) {

        throw new Error(
            "This device does not support GPS location tracking."
        );

    }


    if (
        activeWalkGpsTracker &&
        Number(
            activeWalkGpsTracker.walkId
        ) !==
        Number(
            walk.id
        )
    ) {

        throw new Error(
            "Another walk is already being tracked on this device."
        );

    }


    if (
        isWalkGpsTracking(
            walk.id
        )
    ) {

        return;

    }


    // ========================================
    // LOCAL / OFFLINE WALK
    // ========================================

    const isLocalWalk =
        walk.local_only ===
        true;


    let latestSavedPoint =
        null;


    // ========================================
    // LOAD LAST SAVED SERVER POINT
    // ONLY FOR SERVER-BACKED WALKS
    // ========================================

    if (
        !isLocalWalk && !window.PawsNative
    ) {


        const {
            data: latestPoints,
            error: latestPointError
        } =
            await supabaseClient
                .from(
                    "visit_walk_points"
                )
                .select(
                    "sequence_number, recorded_at, latitude, longitude, accuracy_meters"
                )
                .eq(
                    "walk_id",
                    walk.id
                )
                .order(
                    "sequence_number",
                    {
                        ascending:
                            false
                    }
                )
                .limit(
                    1
                );


        if (
            latestPointError
        ) {

            throw latestPointError;

        }


        latestSavedPoint =
            latestPoints?.[0] ||
            null;

    }


    if (window.PawsNative) {
        const nativeState = await window.Capacitor.Plugins.WalkRecorder.snapshot();
        if (Number(nativeState.state.walkId) !== Number(walk.id)) {
            const result = await supabaseClient.from('visit_walk_points')
                .select('sequence_number, recorded_at, latitude, longitude, accuracy_meters')
                .eq('walk_id', walk.id).order('sequence_number', {ascending: false}).limit(1);
            if (result.error) throw result.error;
            latestSavedPoint = result.data?.[0] || null;
        }
    }

    const pendingQueue =
        loadPendingWalkGpsQueue(
            walk.id
        );


    const latestPendingPoint =
        pendingQueue.length >
        0

            ? pendingQueue[
                pendingQueue.length -
                1
            ]

            : null;


    const lastAcceptedPoint =
        latestPendingPoint

            ? {

                latitude:
                    Number(
                        latestPendingPoint
                            .latitude
                    ),

                longitude:
                    Number(
                        latestPendingPoint
                            .longitude
                    ),

                accuracy:
                    Number(
                        latestPendingPoint
                            .accuracy_meters ||
                        0
                    ),

                timestamp:
                    new Date(
                        latestPendingPoint
                            .recorded_at
                    )
                        .getTime()

            }

            : latestSavedPoint

                ? {

                    latitude:
                        Number(
                            latestSavedPoint
                                .latitude
                        ),

                    longitude:
                        Number(
                            latestSavedPoint
                                .longitude
                        ),

                    accuracy:
                        Number(
                            latestSavedPoint
                                .accuracy_meters ||
                            0
                        ),

                    timestamp:
                        new Date(
                            latestSavedPoint
                                .recorded_at
                        )
                            .getTime()

                }

                : null;


    const highestSequence =
        Math.max(

            Number(
                latestSavedPoint
                    ?.sequence_number ??
                -1
            ),

            Number(
                latestPendingPoint
                    ?.sequence_number ??
                -1
            )

        );


    const pendingDistance =
        latestPendingPoint
            ?.distance_meters_total;


    const pendingPointCount =
        latestPendingPoint
            ?.point_count_total;


    const tracker = {

        walkId:
            Number(
                walk.id
            ),

        visitId:
            Number(
                walk.visit_id
            ),

        startedAt:
            new Date(
                walk.started_at
            )
                .getTime(),

        watchId:
            null,

        nextSequence:
            highestSequence +
            1,

        distanceMeters:
            Number(
                pendingDistance ??
                walk.distance_meters ??
                0
            ),

        pointCount:
            Number(
                pendingPointCount ??
                walk.point_count ??
                0
            ),

        lastAcceptedPoint:
            lastAcceptedPoint,

        pendingQueue:
            pendingQueue,

        flushPromise:
            null,

        lastSyncError:
            null,

        permissionErrorShown:
            false,

        localOnly:
            isLocalWalk

    };


    activeWalkGpsTracker =
        tracker;


    if (window.PawsNative) {
        try {
            await window.PawsNative.start(tracker, walk);
            updateWalkLiveUi();
            return;
        } catch (error) {
            activeWalkGpsTracker = null;
            throw error;
        }
    }

    tracker.watchId =
        navigator.geolocation
            .watchPosition(

                position => {

                    handleWalkGpsPosition(
                        position,
                        tracker
                    );

                },

                error => {

                    handleWalkGpsError(
                        error,
                        tracker
                    );

                },

                {

                    enableHighAccuracy:
                        true,

                    maximumAge:
                        0,

                    timeout:
                        15000

                }

            );


    updateWalkLiveUi();


    if (
        !isLocalWalk
    ) {

        flushWalkGpsQueue(
            tracker
        );

    }

}

// ========================================
// STOP WALK GPS TRACKING
// ========================================

async function stopWalkGpsTracking(
    walkId
) {


    const tracker =
        activeWalkGpsTracker;


    if (
        !tracker ||
        Number(
            tracker.walkId
        ) !==
        Number(
            walkId
        )
    ) {

        return null;

    }


    if (tracker.native) {
        await window.PawsNative.stop(tracker);
    }
    if (!tracker.native && tracker.watchId !== null) {


        navigator.geolocation
            .clearWatch(
                tracker.watchId
            );

    }


    tracker.watchId =
        null;


    stopWalkUiTimer();


    activeWalkGpsTracker =
        null;


    return tracker;

}


// ========================================
// PENDING WALK FINISH STORAGE KEY
// ========================================

function getPendingWalkFinishStorageKey(
    walkId
) {


    return (
        `paws-in-stride-walk-finish-${walkId}`
    );

}


// ========================================
// LOAD PENDING WALK FINISH
// ========================================

function loadPendingWalkFinish(
    walkId
) {


    try {


        const value =
            localStorage.getItem(
                getPendingWalkFinishStorageKey(
                    walkId
                )
            );


        if (
            !value
        ) {

            return null;

        }


        return JSON.parse(
            value
        );


    } catch (
        error
    ) {


        console.warn(
            "Unable to load pending walk finish:",
            error
        );


        return null;

    }

}


// ========================================
// SAVE PENDING WALK FINISH
// ========================================

function savePendingWalkFinish(
    walkId,
    finishData
) {


    try {


        localStorage.setItem(

            getPendingWalkFinishStorageKey(
                walkId
            ),

            JSON.stringify(
                finishData
            )

        );


    } catch (
        error
    ) {


        console.error(
            "Unable to save pending walk finish:",
            error
        );


        throw new Error(
            "We couldn't safely save this walk on the device."
        );

    }

}


// ========================================
// CLEAR PENDING WALK FINISH
// ========================================

function clearPendingWalkFinish(
    walkId
) {


    try {


        localStorage.removeItem(
            getPendingWalkFinishStorageKey(
                walkId
            )
        );


    } catch (
        error
    ) {


        console.warn(
            "Unable to clear pending walk finish:",
            error
        );

    }

}


// ========================================
// NETWORK-LIKE WALK ERROR
// ========================================

// ========================================
// NO-SERVICE GUARDS
// ========================================
//
// With no service the phone can still look online, and a request then
// hangs instead of failing. Anything already saved on this phone must
// never wait on one of those, or the buttons get stuck.
// ========================================

var walkFinishFlushHold =
    0;

var walkFinishSyncsInFlight =
    null;

function withWalkNetworkTimeout(
    work,
    ms = 15000
) {

    let timer;

    return Promise.race([
        Promise.resolve(work),
        new Promise((_, reject) => {
            timer = setTimeout(
                () => reject(new TypeError("Network request timed out (no service).")),
                ms
            );
        })
    ]).finally(() => clearTimeout(timer));

}

// Wait for a sync of something already saved on this phone, but no
// longer than ms. If it's still going, it finishes in the background
// and redraws the screen itself.
function waitForSync(
    work,
    ms = 12000
) {

    const running =
        Promise.resolve(work);

    running.catch(error => console.warn("Background sync ended with an error:", error));

    let timer;

    return Promise.race([
        running,
        new Promise(resolve => {
            timer = setTimeout(() => resolve(false), ms);
        })
    ]).finally(() => clearTimeout(timer));

}

function isWalkNetworkError(
    error
) {


    const message =
        String(
            error?.message ||
            error ||
            ""
        )
            .toLowerCase();


    return (

        error instanceof TypeError ||

        message.includes(
            "failed to fetch"
        ) ||

        message.includes(
            "load failed"
        ) ||

        message.includes(
            "network"
        )

    );

}


// ========================================
// CONVERT LOCAL WALK TO SERVER WALK
// ========================================

async function convertLocalWalkToServerWalk(
    localWalk
) {


    if (
        !localWalk ||
        localWalk.local_only !==
        true
    ) {

        return localWalk;

    }


    const localWalkId =
        localWalk.id;


    // ========================================
    // CREATE REAL SERVER WALK
    // ========================================

    let serverWalk =
        null;


    const {
        data,
        error
    } =
        await supabaseClient
            .from(
                "visit_walks"
            )
            .insert({

                visit_id:
                    localWalk.visit_id,

                tracking_session_id:
                    localWalk.tracking_session_id,

                status:
                    "in_progress",

                started_at:
                    localWalk.started_at,

                distance_meters:
                    Number(
                        localWalk.distance_meters ||
                        0
                    ),

                point_count:
                    Number(
                        localWalk.point_count ||
                        0
                    )

            })
            .select("*")
            .single();


    if (
        error
    ) {


        // ========================================
        // WALK MAY ALREADY EXIST FROM AN
        // EARLIER SYNC ATTEMPT
        // ========================================

        if (
            error.code ===
            "23505"
        ) {


            const {
                data: existingWalk,
                error: existingWalkError
            } =
                await supabaseClient
                    .from(
                        "visit_walks"
                    )
                    .select("*")
                    .eq(
                        "visit_id",
                        localWalk.visit_id
                    )
                    .single();


            if (
                existingWalkError
            ) {

                throw existingWalkError;

            }


            serverWalk =
                existingWalk;


        } else {


            throw error;

        }


    } else {


        serverWalk =
            data;

    }


    if (
        !serverWalk
    ) {

        throw new Error(
            "The offline walk could not be created on the server."
        );

    }


    // ========================================
    // MOVE LOCAL GPS QUEUE TO SERVER WALK ID
    // ========================================

    const localQueue =
        loadPendingWalkGpsQueue(
            localWalkId
        );


    const serverQueue =
        localQueue.map(
            point => ({

                ...point,

                walk_id:
                    serverWalk.id

            })
        );


    savePendingWalkGpsQueue(
        serverWalk.id,
        serverQueue
    );


    savePendingWalkGpsQueue(
        localWalkId,
        []
    );


    // ========================================
    // MOVE PENDING FINISH TO SERVER WALK ID
    // ========================================

    const pendingFinish =
        loadPendingWalkFinish(
            localWalkId
        );


    if (
        pendingFinish
    ) {


        savePendingWalkFinish(
            serverWalk.id,
            pendingFinish
        );


        clearPendingWalkFinish(
            localWalkId
        );

    }


    // ========================================
    // REPLACE TEMPORARY WALK IN LOCAL STATE
    // ========================================

    const localWalkIndex =
        allVisitWalks.findIndex(

            walk =>

                Number(
                    walk.id
                ) ===
                Number(
                    localWalkId
                )

        );


    if (
        localWalkIndex !==
        -1
    ) {


        allVisitWalks[
            localWalkIndex
        ] =
            serverWalk;


    } else {


        replaceAdminVisitWalk(
            serverWalk
        );

    }


    // ========================================
    // SERVER NOW OWNS THIS WALK
    // REMOVE THE TEMPORARY DEVICE COPY
    // ========================================

    clearLocalVisitWalk(
        localWalk.visit_id
    );


    console.log(
        "Offline walk converted to server walk:",
        localWalkId,
        "→",
        serverWalk.id
    );


    return serverWalk;

}


// ========================================
// SYNC PENDING WALK FINISH
// ========================================

function syncPendingWalkFinish(
    walkId,
    shouldRender = true
) {

    walkFinishSyncsInFlight ||= new Map();

    const key =
        String(walkId);

    if (walkFinishSyncsInFlight.has(key)) {
        return walkFinishSyncsInFlight.get(key);
    }

    const run =
        syncPendingWalkFinishOnce(
            walkId,
            shouldRender
        ).finally(() => {
            walkFinishSyncsInFlight.delete(key);
        });

    walkFinishSyncsInFlight.set(key, run);

    return run;

}

async function syncPendingWalkFinishOnce(
    walkId,
    shouldRender = true
) {


    let walk =
        allVisitWalks.find(

            item =>

                Number(
                    item.id
                ) ===
                Number(
                    walkId
                )

        );


    if (
        !walk
    ) {

        return false;

    }


    let pendingFinish =
        loadPendingWalkFinish(
            walk.id
        );


    if (
        !pendingFinish
    ) {

        return true;

    }


    try {


        // ========================================
        // CONVERT OFFLINE WALK TO REAL SERVER WALK
        // ========================================

        if (
            walk.local_only ===
            true
        ) {


            walk =
                await withWalkNetworkTimeout(
                    convertLocalWalkToServerWalk(
                        walk
                    ),
                    20000
                );


            walkId =
                walk.id;


            pendingFinish =
                loadPendingWalkFinish(
                    walk.id
                );


            if (
                !pendingFinish
            ) {

                throw new Error(
                    "The saved walk finish could not be recovered after syncing."
                );

            }

        }


        // ========================================
        // LOAD WAITING GPS POINTS
        // ========================================

        const pendingQueue =
            loadPendingWalkGpsQueue(
                walk.id
            );


        const tracker = {

            walkId:
                Number(
                    walk.id
                ),

            visitId:
                Number(
                    walk.visit_id
                ),

            pendingQueue:
                pendingQueue,

            flushPromise:
                null,

            distanceMeters:
                Number(
                    pendingFinish
                        .distance_meters ||
                    walk.distance_meters ||
                    0
                ),

            pointCount:
                Number(
                    pendingFinish
                        .point_count ||
                    walk.point_count ||
                    0
                ),

            lastSyncError:
                null,

            localOnly:
                false

        };


        // ========================================
        // FIRST SYNC ANY WAITING GPS POINTS
        // ========================================

        await flushWalkGpsQueue(
            tracker
        );


        if (
            tracker.pendingQueue.length >
            0
        ) {


            console.warn(
                "Walk finish is waiting for GPS points to sync."
            );


            if (
                shouldRender
            ) {

                renderAdminDayServices();

            }


            return false;

        }


        // ========================================
        // THEN FINALIZE THE WALK
        // ========================================

        const {
            data,
            error
        } =
            await withWalkNetworkTimeout(
                supabaseClient
                .from(
                    "visit_walks"
                )
                .update({
                    status:
                        "completed",

                    ended_at:
                        pendingFinish
                            .ended_at,

                    duration_seconds:
                        pendingFinish
                            .duration_seconds,

                    distance_meters:
                        pendingFinish
                            .distance_meters,

                    point_count:
                        pendingFinish
                            .point_count,

                    updated_at:
                        new Date()
                            .toISOString()

                })
                .eq(
                    "id",
                    walk.id
                )
                .eq(
                    "status",
                    "in_progress"
                )
                .select("*")
                .maybeSingle(),
                20000
            );

        if (
            error
        ) {
            throw error;
        }

        // ========================================
        // HANDLE RETRY AFTER SERVER
        // ALREADY FINISHED
        // ========================================

        let completedWalk =
            data;


        if (
            !completedWalk
        ) {


            const {
                data: existingWalk,
                error: existingWalkError
            } =
                await withWalkNetworkTimeout(
                    supabaseClient
                    .from(
                        "visit_walks"
                    )
                    .select("*")
                    .eq(
                        "id",
                        walk.id
                    )
                    .single(),
                    20000
                );


            if (
                existingWalkError
            ) {

                throw existingWalkError;

            }


            if (
                existingWalk.status !==
                "completed"
            ) {

                throw new Error(
                    "The walk could not be finalized."
                );

            }


            completedWalk =
                existingWalk;

        }


        replaceAdminVisitWalk(
            completedWalk
        );


        clearPendingWalkFinish(
            walk.id
        );


        savePendingWalkGpsQueue(
            walk.id,
            []
        );


        if (
            shouldRender
        ) {

            renderAdminDayServices();

        }


        console.log(
            "Pending walk synced successfully:",
            walk.id
        );


        return true;


    } catch (
        error
    ) {


        if (
            isWalkNetworkError(
                error
            )
        ) {


            console.warn(
                "Walk saved locally and waiting for connection:",
                error
            );


            if (
                shouldRender
            ) {

                renderAdminDayServices();

            }


            return false;

        }


        throw error;

    }

}


// ========================================
// SYNC ALL PENDING WALK FINISHES
// ========================================

async function syncAllPendingWalkFinishes() {


    if (
        !navigator.onLine
    ) {

        return;

    }


    let changed =
        false;


    for (
        const walk of
        allVisitWalks
    ) {


        const pendingFinish =
            loadPendingWalkFinish(
                walk.id
            );


        if (
            !pendingFinish
        ) {

            continue;

        }


        try {


            const synced =
                await syncPendingWalkFinish(
                    walk.id,
                    false
                );


            if (
                synced
            ) {

                changed =
                    true;

            }


        } catch (
            error
        ) {


            console.error(
                "Unable to auto-sync pending walk:",
                error
            );

        }

    }


    if (
        changed
    ) {

        renderAdminDayServices();

    }

}


// ========================================
// RETRY PENDING WALK SYNC
// ========================================

async function retryPendingWalkSync(
    visitId
) {


    const walk =
        getVisitWalk(
            visitId
        );


    if (
        !walk
    ) {

        throw new Error(
            "Walk session not found."
        );

    }


    const pendingFinish =
        loadPendingWalkFinish(
            walk.id
        );


    if (
        !pendingFinish
    ) {

        renderAdminDayServices();

        return;

    }

    await waitForSync(
        syncPendingWalkFinish(
            walk.id
        )
    );

}


// ========================================
// AUTO-SYNC WHEN CONNECTION RETURNS
// ========================================

window.addEventListener(
    "online",
    async () => {


        console.log(
            "Connection restored. Checking pending check-ins, walks, and visits."
        );


        // ========================================
        // SYNC PENDING VISIT CHECK-INS
        // ========================================

        await syncAllPendingVisitCheckIns();


        // ========================================
        // SYNC PENDING WALK FINISHES
        // ========================================

        await syncAllPendingWalkFinishes();


        // ========================================
        // SYNC PENDING VISIT FINISHES
        // ========================================

        await syncAllPendingVisitFinishes();

    }
);

// ========================================
// START VISIT WALK
// ========================================

function getLocalVisitWalkStorageKey(
    visitId
) {

    return `paws-in-stride-local-walk-${visitId}`;

}


function loadLocalVisitWalk(
    visitId
) {

    try {


        const savedWalk =
            localStorage.getItem(
                getLocalVisitWalkStorageKey(
                    visitId
                )
            );


        if (
            !savedWalk
        ) {

            return null;

        }


        const parsedWalk =
            JSON.parse(
                savedWalk
            );


        if (
            !parsedWalk ||
            parsedWalk.local_only !==
            true
        ) {

            return null;

        }


        return parsedWalk;


    } catch (
        error
    ) {


        console.error(
            "Unable to load local walk:",
            error
        );


        return null;

    }

}


function saveLocalVisitWalk(
    walk
) {

    if (
        !walk ||
        walk.local_only !==
        true
    ) {

        return;

    }


    try {


        localStorage.setItem(

            getLocalVisitWalkStorageKey(
                walk.visit_id
            ),

            JSON.stringify(
                walk
            )

        );


    } catch (
        error
    ) {


        console.error(
            "Unable to save local walk:",
            error
        );

    }

}


function clearLocalVisitWalk(
    visitId
) {

    try {


        localStorage.removeItem(
            getLocalVisitWalkStorageKey(
                visitId
            )
        );


    } catch (
        error
    ) {


        console.error(
            "Unable to clear local walk:",
            error
        );

    }

}


function createWalkTrackingSessionId() {

    if (
        window.crypto &&
        typeof window.crypto.randomUUID ===
        "function"
    ) {

        return window.crypto.randomUUID();

    }


    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx"
        .replace(

            /[xy]/g,

            character => {


                const randomValue =
                    Math.floor(
                        Math.random() *
                        16
                    );


                const value =
                    character ===
                    "x"

                        ? randomValue

                        : (
                            randomValue &
                            0x3 |
                            0x8
                        );


                return value.toString(
                    16
                );

            }

        );

}


function createLocalVisitWalk(
    visitId
) {


    const startedAt =
        new Date()
            .toISOString();


    const temporaryWalkId =
        -Math.abs(
            Date.now()
        );


    const trackingSessionId =
        createWalkTrackingSessionId();


    const walk = {

        id:
            temporaryWalkId,

        visit_id:
            Number(
                visitId
            ),

        tracking_session_id:
            trackingSessionId,

        status:
            "in_progress",

        started_at:
            startedAt,

        ended_at:
            null,

        duration_seconds:
            0,

        distance_meters:
            0,

        point_count:
            0,

        encoded_polyline:
            null,

        local_only:
            true

    };


    // ========================================
    // SAVE LOCAL WALK IMMEDIATELY
    // ========================================

    saveLocalVisitWalk(
        walk
    );


    return walk;

}


async function startVisitWalk(
    visitId
) {
    if (window.PawsNative) await window.PawsNative.prepare();



    const visit =
        allVisits.find(

            item =>

                Number(
                    item.id
                ) ===
                Number(
                    visitId
                )

        );


    if (
        !visit
    ) {

        throw new Error(
            "Visit not found."
        );

    }


    if (
        !isWalkingService(
            visit
        )
    ) {

        throw new Error(
            "Walk tracking is only available for walking services."
        );

    }


    let walk =
        getVisitWalk(
            visitId
        );


    // ========================================
    // EXISTING COMPLETED WALK
    // ========================================

    if (
        walk?.status ===
        "completed"
    ) {

        throw new Error(
            "This walk has already been completed."
        );

    }


    // ========================================
    // EXISTING LOCAL WALK
    // ========================================

    if (
        walk?.local_only ===
        true
    ) {


        saveLocalVisitWalk(
            walk
        );


        await startWalkGpsTracking(
            walk
        );


        renderAdminDayServices();


        startWalkUiTimer();


        return;

    }


    // ========================================
    // OFFLINE START
    // ========================================

    if (
        !navigator.onLine
    ) {


        if (
            !walk
        ) {


            walk =
                createLocalVisitWalk(
                    visitId
                );


            replaceAdminVisitWalk(
                walk
            );

        }


        if (
            walk.local_only ===
            true
        ) {

            saveLocalVisitWalk(
                walk
            );

        }


        await startWalkGpsTracking(
            walk
        );


        renderAdminDayServices();


        startWalkUiTimer();


        return;

    }


    // ========================================
    // ONLINE EXISTING WALK LOOKUP
    // ========================================

    try {


        if (
            !walk
        ) {


            const {
                data: existingWalk,
                error: existingWalkError
            } =
                await supabaseClient
                    .from(
                        "visit_walks"
                    )
                    .select("*")
                    .eq(
                        "visit_id",
                        visitId
                    )
                    .maybeSingle();


            if (
                existingWalkError
            ) {

                throw existingWalkError;

            }


            if (
                existingWalk
            ) {


                replaceAdminVisitWalk(
                    existingWalk
                );


                walk =
                    existingWalk;

            }

        }


        // ========================================
        // CREATE SERVER WALK
        // ========================================

        if (
            !walk
        ) {


            const {
                data,
                error
            } =
                await supabaseClient
                    .from(
                        "visit_walks"
                    )
                    .insert({

                        visit_id:
                            visitId

                    })
                    .select("*")
                    .single();


            if (
                error
            ) {


                if (
                    error.code ===
                    "23505"
                ) {


                    const {
                        data: recoveredWalk,
                        error: recoveryError
                    } =
                        await supabaseClient
                            .from(
                                "visit_walks"
                            )
                            .select("*")
                            .eq(
                                "visit_id",
                                visitId
                            )
                            .single();


                    if (
                        recoveryError
                    ) {

                        throw recoveryError;

                    }


                    walk =
                        recoveredWalk;


                } else {


                    throw error;

                }


            } else {


                walk =
                    data;

            }


            replaceAdminVisitWalk(
                walk
            );

        }


    } catch (
        error
    ) {


        // ========================================
        // NETWORK DROPPED DURING START
        // ========================================

        if (
            isWalkNetworkError(
                error
            )
        ) {


            walk =
                getVisitWalk(
                    visitId
                );


            if (
                !walk
            ) {


                walk =
                    createLocalVisitWalk(
                        visitId
                    );


                replaceAdminVisitWalk(
                    walk
                );

            }


            if (
                walk.local_only ===
                true
            ) {

                saveLocalVisitWalk(
                    walk
                );

            }


        } else {


            throw error;

        }

    }


    // ========================================
    // START GPS
    // ========================================

    await startWalkGpsTracking(
        walk
    );


    renderAdminDayServices();


    startWalkUiTimer();

}

// ========================================
// FINISH VISIT WALK
// ========================================

async function finishVisitWalk(
    visitId
) {

    // The walk ends the moment Finish Walk is tapped, however long
    // stopping GPS or syncing takes afterwards.
    const finishedAt =
        new Date();

    // No uploads until the finish is saved on this phone.
    walkFinishFlushHold++;

    let walkId;

    try {

        walkId =
            await saveVisitWalkFinishOnPhone(
                visitId,
                finishedAt
            );

    } finally {

        walkFinishFlushHold =
            Math.max(0, walkFinishFlushHold - 1);

    }

    renderAdminDayServices();

    // Try to upload now. With no service the card shows
    // "Saved on this phone • Waiting to sync" and it syncs later.
    // Upload in the background. The buttons are free right away, so
    // Finish Visit works even while the walk is still uploading.
    syncInBackground(
        () => syncPendingWalkFinish(walkId)
    );

}

async function saveVisitWalkFinishOnPhone(
    visitId,
    finishedAt = new Date()
) {

    const walk =
        getVisitWalk(
            visitId
        );


    if (
        !walk
    ) {

        throw new Error(
            "Active walk not found."
        );

    }


    if (window.PawsNative) await window.PawsNative.beforeFinish(walk);

    // ========================================
    // ALREADY SAVED LOCALLY
    // JUST TRY TO SYNC AGAIN
    // ========================================

    const existingPendingFinish =
        loadPendingWalkFinish(
            walk.id
        );


    if (
        existingPendingFinish
    ) {

        return walk.id;

    }

    if (
        walk.status !==
        "in_progress"
    ) {

        throw new Error(
            "This walk is not currently active."
        );

    }


    // ========================================
    // STOP GPS IMMEDIATELY
    // ========================================

    let tracker =
        null;


    if (
        activeWalkGpsTracker &&
        Number(
            activeWalkGpsTracker.walkId
        ) ===
        Number(
            walk.id
        )
    ) {


        tracker =
            await stopWalkGpsTracking(
                walk.id
            );

    }


    // ========================================
    // RESTORE ANY WAITING POINTS
    // ========================================

    if (
        !tracker
    ) {


        const pendingQueue =
            loadPendingWalkGpsQueue(
                walk.id
            );


        tracker = {

            walkId:
                Number(
                    walk.id
                ),

            visitId:
                Number(
                    walk.visit_id
                ),

            pendingQueue:
                pendingQueue,

            flushPromise:
                null,

            distanceMeters:
                Number(
                    pendingQueue.at(
                        -1
                    )
                        ?.distance_meters_total ??
                    walk.distance_meters ??
                    0
                ),

            pointCount:
                Number(
                    pendingQueue.at(
                        -1
                    )
                        ?.point_count_total ??
                    walk.point_count ??
                    0
                ),

            lastSyncError:
                null

        };

    }


    // ========================================
    // BUILD FINAL WALK TOTALS
    // ========================================

    const endedAt =
        finishedAt;

    const startedAt =
        new Date(
            walk.started_at
        );


    const durationSeconds =
        Math.max(

            0,

            Math.round(

                (
                    endedAt.getTime() -
                    startedAt.getTime()
                ) /
                1000

            )

        );


    const pendingFinish = {

        ended_at:
            endedAt
                .toISOString(),

        duration_seconds:
            durationSeconds,

        distance_meters:
            Number(
                tracker.distanceMeters ||
                0
            )
                .toFixed(
                    2
                ),

        point_count:
            Number(
                tracker.pointCount ||
                0
            ),

        saved_at:
            new Date()
                .toISOString()

    };


    // ========================================
    // SAVE FINAL WALK ON PHONE FIRST
    // ========================================

    savePendingWalkFinish(
        walk.id,
        pendingFinish
    );


    // ========================================
    // UPDATE LOCAL DISPLAY IMMEDIATELY
    // ========================================

    updateLocalWalkTotals(

        walk.id,

        Number(
            pendingFinish
                .distance_meters
        ),

        Number(
            pendingFinish
                .point_count
        )

    );


    renderAdminDayServices();

    return walk.id;

}

// ========================================
// VISIT FINISH STORAGE KEY
// ========================================

function getPendingVisitFinishStorageKey(
    visitId
) {


    return (
        `paws-in-stride-visit-finish-${visitId}`
    );

}


// ========================================
// LOAD PENDING VISIT FINISH
// ========================================

function loadPendingVisitFinish(
    visitId
) {


    try {


        const value =
            localStorage.getItem(
                getPendingVisitFinishStorageKey(
                    visitId
                )
            );


        if (
            !value
        ) {

            return null;

        }


        return JSON.parse(
            value
        );


    } catch (
        error
    ) {


        console.warn(
            "Unable to load pending visit finish:",
            error
        );


        return null;

    }

}


// ========================================
// SAVE PENDING VISIT FINISH
// ========================================

function savePendingVisitFinish(
    visitId,
    finishData
) {


    try {


        localStorage.setItem(

            getPendingVisitFinishStorageKey(
                visitId
            ),

            JSON.stringify(
                finishData
            )

        );


    } catch (
        error
    ) {


        console.warn(
            "Unable to save pending visit finish:",
            error
        );

    }

}


// ========================================
// CLEAR PENDING VISIT FINISH
// ========================================

function clearPendingVisitFinish(
    visitId
) {


    try {


        localStorage.removeItem(
            getPendingVisitFinishStorageKey(
                visitId
            )
        );


    } catch (
        error
    ) {


        console.warn(
            "Unable to clear pending visit finish:",
            error
        );

    }

}


// ========================================
// SYNC PENDING VISIT FINISH
// ========================================

async function syncPendingVisitFinish(
    visitId,
    shouldRender = true
) {


    const visit =
        allVisits.find(

            item =>

                Number(
                    item.id
                ) ===
                Number(
                    visitId
                )

        );


    if (
        !visit
    ) {

        return false;

    }


    const pendingFinish =
        loadPendingVisitFinish(
            visit.id
        );


    if (
        !pendingFinish
    ) {

        return true;

    }


    try {

        // This phone may have had an old copy, or someone else finished the
        // visit meanwhile: never move the check-in or finish time later
        // than the server already has.
        let onServer = null;

        try {
            onServer = await fetchAdminVisitFromServer(visit.id, 20000);
        } catch (lookError) {
            if (isWalkNetworkError(lookError)) {
                throw lookError;     // waits for a connection (below)
            }
            onServer = null;
        }

        const checkedInAt =
            earlierAdminTime(
                onServer?.checked_in_at,
                pendingFinish.checked_in_at
            );

        const finishedOnServer =
            isAdminVisitAlreadyFinished(onServer);

        const completedAt =
            finishedOnServer
                ? earlierAdminTime(onServer.completed_at, pendingFinish.completed_at)
                : pendingFinish.completed_at;

        const keptServerFinish =
            finishedOnServer &&
            completedAt === onServer.completed_at;

        let data = onServer;

        if (
            !keptServerFinish ||
            checkedInAt !== onServer.checked_in_at
        ) {

            const result = await withWalkNetworkTimeout(
                supabaseClient
                    .from("visits")
                    .update({
                        status:
                            "completed",

                        checked_in_at:
                            checkedInAt,

                        completed_at:
                            completedAt

                    })
                    .eq("id", visit.id)
                    .select("*")
                    .single(),
                20000
            );

            if (result.error) {
                throw result.error;
            }

            data = result.data;

        }

        if (keptServerFinish) {
            window.pisNotice?.(
                `Already finished at ${adminCheckInClock(completedAt)}, so that time was kept.`,
                "info"
            );
        }


        replaceAdminVisit(
            data
        );


        clearPendingVisitFinish(
            visit.id
        );

        // The finish already includes the check-in time.
        clearPendingVisitCheckIn(
            visit.id
        );


        if (
            shouldRender
        ) {


            renderAdminCalendar();


            renderAdminDayServices();

        }


        console.log(
            "Pending visit synced successfully:",
            visit.id
        );


        return true;


    } catch (
        error
    ) {


        if (
            isWalkNetworkError(
                error
            )
        ) {


            console.warn(
                "Visit saved locally and waiting for connection:",
                error
            );


            if (
                shouldRender
            ) {

                renderAdminDayServices();

            }


            return false;

        }


        throw error;

    }

}


// ========================================
// SYNC ALL PENDING VISIT FINISHES
// ========================================

async function syncAllPendingVisitFinishes(
    shouldRender = true
) {


    if (
        !navigator.onLine
    ) {

        return;

    }


    let changed =
        false;


    for (
        const visit of
        allVisits
    ) {


        const pendingFinish =
            loadPendingVisitFinish(
                visit.id
            );


        if (
            !pendingFinish
        ) {

            continue;

        }


        try {


            const synced =
                await syncPendingVisitFinish(
                    visit.id,
                    false
                );


            if (
                synced
            ) {

                changed =
                    true;

            }


        } catch (
            error
        ) {


            console.error(
                "Unable to auto-sync pending visit:",
                error
            );

        }

    }


    if (
        changed &&
        shouldRender
    ) {


        renderAdminCalendar();


        renderAdminDayServices();

    }

}


// ========================================
// RETRY PENDING VISIT SYNC
// ========================================

async function retryPendingVisitSync(
    visitId
) {

    const walk =
        getVisitWalk(
            visitId
        );

    const waiting =
        loadPendingVisitFinish(visitId) ||
        (walk && loadPendingWalkFinish(walk.id));

    if (!waiting) {
        renderAdminDayServices();
        return;
    }

    await waitForSync(
        syncVisitInOrder(
            visitId
        )
    );

}

// ========================================
// FINISH VISIT
// ========================================

async function finishVisit(
    visitId
) {

    const visit =
        allVisits.find(
            item =>
                Number(item.id) ===
                Number(visitId)
        );

    if (!visit) {
        throw new Error(
            "Visit not found."
        );
    }

    // ========================================
    // SAVE VISIT ON PHONE FIRST
    // (works with or without service)
    // ========================================

    let pendingFinish =
        loadPendingVisitFinish(
            visit.id
        );

    if (!pendingFinish) {

        const completedAt =
            new Date()
                .toISOString();

        pendingFinish = {
            checked_in_at:
                visit.checked_in_at ||
                completedAt,
            completed_at:
                completedAt,
            saved_at:
                completedAt
        };

        savePendingVisitFinish(
            visit.id,
            pendingFinish
        );

    }

    // ========================================
    // SHOW IT AS FINISHED RIGHT AWAY
    // ========================================

    visit.status =
        "completed";
    visit.checked_in_at =
        pendingFinish.checked_in_at;
    visit.completed_at =
        pendingFinish.completed_at;

    renderAdminCalendar();
    renderAdminDayServices();

    // ========================================
    // UPLOAD IN THE BACKGROUND
    // (walk first, then the visit; retries on its own)
    // ========================================

    syncInBackground(
        () => syncVisitInOrder(visit.id)
    );

}

// ========================================
// SYNC ONE VISIT IN ORDER
// ========================================
// The walk goes up first, then the finished visit. A walk that can't
// upload yet doesn't hold the visit back. Errors (other than no
// service) are passed on so Retry Sync can show them.
// ========================================

async function syncVisitInOrder(
    visitId
) {

    let walkError =
        null;

    const walk =
        getVisitWalk(
            visitId
        );

    if (
        walk &&
        loadPendingWalkFinish(
            walk.id
        )
    ) {

        try {
            await syncPendingWalkFinish(
                walk.id
            );
        } catch (error) {
            walkError =
                error;
        }

    }

    await syncPendingVisitFinish(
        visitId
    );

    if (walkError) {
        throw walkError;
    }

}

// ========================================
// SYNC IN THE BACKGROUND
// ========================================
// Anything saved on this phone (check-ins, walks, finished visits)
// is retried every 20 seconds while the app is open, and when the app
// comes back on screen. Before, it only retried when the phone said
// it was back online, which weak signal often never triggers.
// ========================================

function syncInBackground(
    work
) {

    Promise.resolve()
        .then(work)
        .catch(error =>
            console.warn(
                "Saved on this phone; sync will retry:",
                error
            )
        );

}

var backgroundSyncRunning =
    false;

function hasAnythingWaitingToSync() {

    try {

        for (
            let index = 0;
            index < localStorage.length;
            index++
        ) {

            const key =
                localStorage.key(index) ||
                "";

            if (
                key.startsWith("paws-in-stride-visit-check-in-") ||
                key.startsWith("paws-in-stride-walk-finish-") ||
                key.startsWith("paws-in-stride-visit-finish-")
            ) {
                return true;
            }

        }

    } catch (error) {
        return false;
    }

    return false;

}

async function syncEverythingWaiting() {

    if (
        backgroundSyncRunning ||
        document.hidden ||
        navigator.onLine === false ||
        !currentUser ||
        !hasAnythingWaitingToSync()
    ) {
        return;
    }

    backgroundSyncRunning =
        true;

    try {

        await syncAllPendingVisitCheckIns();
        await syncAllPendingWalkFinishes();
        await syncAllPendingVisitFinishes();

    } catch (error) {

        console.warn(
            "Background sync will retry:",
            error
        );

    } finally {

        backgroundSyncRunning =
            false;

    }

}

setInterval(
    () => {
        void syncEverythingWaiting();
    },
    20000
);

document.addEventListener(
    "visibilitychange",
    () => {
        if (!document.hidden) {
            void syncEverythingWaiting();
        }
    }
);

// ========================================
// REOPEN VISIT
// ========================================

async function reopenVisit(
    visitId
) {


    const visit =
        allVisits.find(

            item =>

                Number(
                    item.id
                ) ===
                Number(
                    visitId
                )

        );



    if (!visit) {
        throw new Error(
            "Visit not found."
        );
    }

    // Finished on this phone but not uploaded yet: just undo it here.
    if (
        loadPendingVisitFinish(
            visit.id
        )
    ) {

        clearPendingVisitFinish(
            visit.id
        );

        visit.status =
            visit.checked_in_at
                ? "checked_in"
                : "scheduled";
        visit.completed_at =
            null;

        renderAdminCalendar();
        renderAdminDayServices();
        return;

    }



    const nextStatus =
        visit.checked_in_at

            ? "checked_in"

            : "scheduled";



    const {

        data,
        error

    } =
        await supabaseClient
            .from("visits")
            .update({

                status:
                    nextStatus,

                completed_at:
                    null

            })
            .eq(
                "id",
                visitId
            )
            .select("*")
            .single();



    if (error) {

        throw error;

    }



    replaceAdminVisit(
        data
    );


    renderAdminCalendar();


    renderAdminDayServices();

}

// ========================================
// REPLACE VISIT IN LOCAL STATE
// ========================================

// ========================================
// A REFRESH THAT LEFT BEFORE A CHANGE ON THIS PHONE
// ========================================
// Check In (or Finish, Undo...) while a refresh is already on its way:
// the server may have read the visit before the change saved, and that
// answer arrives after it. For a visit changed on this phone after a
// refresh started, that refresh keeps this phone's copy (the next
// refresh brings the server's copy, with the change in it). Without
// this, the Visit In Progress card went away for a moment right after
// Check In and came back with the next refresh.
// ========================================

var adminVisitChangedHereAt =
    new Map();

function keepAdminVisitsChangedSince(
    before,
    startedAt
) {

    if (!adminVisitChangedHereAt.size) {
        return;
    }

    allVisits =
        allVisits.map(visit => {
            const key = String(visit.id);
            const changedAt = adminVisitChangedHereAt.get(key);
            return changedAt && changedAt >= startedAt && before.has(key)
                ? before.get(key)
                : visit;
        });

}


function replaceAdminVisit(updatedVisit) {
    adminVisitChangedHereAt.set(String(updatedVisit.id), Date.now());
    allVisits = allVisits.map(visit =>
        String(visit.id) === String(updatedVisit.id) ? updatedVisit : visit
    );
    keepAdminSavedVisitsCurrent();
    syncAdminSavedRoute();
    void refreshAdminDriveEstimates(true);
    if (activeAdminScreen === 'home') {
        renderAdminTodaySummary();
        renderAdminNeedsAttention();
        renderAdminBestVisitRoute();
        renderAdminFinancialSnapshot();
    }
}

// ========================================
// BUILD SERVICE CARD
// ========================================

// A pet sit is told through its sit updates (notes, photos and care, sent during
// the sit), so it has no final visit report to add. A report written before
// this change can still be opened and edited.
function isAdminPetSittingService(visit) {
    return /pet[\s_-]*sit/i.test(
        `${visit?.service_name || ""} ${visit?.service_type || ""}`
    );
}

function buildAdminServiceCard(
    visit
) {


    const client =
        allProfiles.find(

            profile =>

                profile.id ===
                visit.client_id

        );



    const clientName =
        client?.full_name ||
        client?.email ||
        "Unknown Client";



    const household =
        allHouseholds.find(

            item =>

                item.client_id ===
                visit.client_id

        );



    const addressParts =
        [];



    if (
        household?.street_address
    ) {


        addressParts.push(
            household.street_address
        );

    }



    if (
        household?.address_line_2
    ) {


        addressParts.push(
            household.address_line_2
        );

    }



    const cityState =
        [

            household?.city,
            household?.state

        ]
            .filter(Boolean)
            .join(", ");



    const cityStateZip =
        `${cityState}${

            household?.zip_code

                ? ` ${household.zip_code}`

                : ""

        }`
            .trim();



    if (
        cityStateZip
    ) {


        addressParts.push(
            cityStateZip
        );

    }



    const clientAddress =
        addressParts.join(
            ", "
        );



    const googleMapsUrl =
        clientAddress

            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                clientAddress
            )}`

            : "";



    const pets =
        getAdminPetsForVisit(
            visit
        );



    const petNames =
        pets.length >
        0

            ? pets.map(

                pet =>
                    pet.name

            )

            : [
                "Pet not assigned"
            ];



    const price =
        Number(
            visit.price ||
            0
        );



    const progress =
        getVisitProgressInfo(
            visit
        );



    const cardStateClass =
        progress.state ===
        "completed"

            ? "admin-service-card-completed"

            : progress.state ===
                "checked_in"

                ? "admin-service-card-in-progress"

                : "";



    return `

        <article class="admin-service-card ${cardStateClass}">


            ${buildVisitProgressIcon(
                progress
            )}


            <div class="admin-service-top">


                <div>


                    <div class="admin-service-time">

                        ${escapeHtml(

                            visit.time_window ||
                            "Time not set"

                        )}

                    </div>


                    <h5>

                        ${escapeHtml(

                            visit.service_name ||
                            visit.service_type ||
                            "Service"

                        )}

                    </h5>


                </div>


                <div class="admin-service-statuses">


                    <span class="service-status">

                        ${escapeHtml(

                            formatStatus(
                                visit.status
                            )

                        )}

                    </span>


                    <span class="service-status admin-payment-status">

                        ${escapeHtml(

                            formatStatus(
                                visit.payment_status
                            )

                        )}

                    </span>


                </div>


            </div>


            <div class="admin-service-main-grid">


                <div class="admin-service-detail">


                    <span>
                        Client
                    </span>


                    <strong>

                        ${escapeHtml(
                            clientName
                        )}

                    </strong>


                    ${
                        client?.phone

                            ? `

                                <small>
                                    ${escapeHtml(
                                        client.phone
                                    )}
                                </small>

                            `

                            : ""
                    }


                    ${
                        clientAddress

                            ? `

                                <a
                                    href="${escapeHtml(
                                        googleMapsUrl
                                    )}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="admin-client-address"
                                >
                                    ${escapeHtml(
                                        clientAddress
                                    )}
                                </a>

                            `

                            : `

                                <small>
                                    Address not added
                                </small>

                            `
                    }


                </div>


                <div class="admin-service-detail">


                    <span>

                        ${
                            petNames.length ===
                            1

                                ? "Pet"

                                : "Pets"
                        }

                    </span>


                    <div class="service-pet-chips admin-service-pet-chips">


                        ${petNames

                            .map(

                                name => `

                                    <span class="service-pet-chip">
                                        ${escapeHtml(
                                            name
                                        )}
                                    </span>

                                `

                            )

                            .join("")}


                    </div>


                </div>


                <div class="admin-service-detail">


                    <span>
                        Price
                    </span>


                    <strong>
                        $${price.toFixed(2)}
                    </strong>


                </div>


            </div>


            ${buildAdminVisitProgressSection(
                visit,
                progress
            )}


        </article>

    `;

}

// ========================================
// MEET & GREET SERVICE CHECK
// ========================================

function isMeetAndGreetService(
    visit
) {


    const serviceName =
        String(

            visit?.service_name ||
            visit?.service_type ||
            ""

        )
            .trim()
            .toLowerCase();


    return (
        serviceName.includes(
            "meet & greet"
        ) ||
        serviceName.includes(
            "meet and greet"
        )
    );

}

// ========================================
// VISIT PROGRESS INFO
// ========================================

function getVisitProgressInfo(
    visit
) {


    const status =
        String(
            visit.status ||
            ""
        )
            .trim()
            .toLowerCase();



    const hasCheckedIn =
        Boolean(
            visit.checked_in_at
        );



    const hasCompleted =
        Boolean(
            visit.completed_at
        ) ||
        status ===
        "completed";



    if (
        hasCompleted
    ) {


        return {

            state:
                "completed",

            checkedInAt:
                visit.checked_in_at,

            completedAt:
                visit.completed_at,

            minutes:
                getVisitDurationMinutes(
                    visit
                )

        };

    }



    if (
        hasCheckedIn ||
        status ===
        "checked_in"
    ) {


        return {

            state:
                "checked_in",

            checkedInAt:
                visit.checked_in_at,

            completedAt:
                null,

            minutes:
                null

        };

    }



    return {

        state:
            "scheduled",

        checkedInAt:
            null,

        completedAt:
            null,

        minutes:
            null

    };

}



// ========================================
// VISIT PROGRESS ICON
// ========================================

function buildVisitProgressIcon(
    progress
) {


    if (
        progress.state ===
        "completed"
    ) {


        return `

            <div
                class="admin-visit-progress-icon admin-visit-progress-complete"
                title="Visit complete"
                aria-label="Visit complete"
            >
                ✓
            </div>

        `;

    }



    if (
        progress.state ===
        "checked_in"
    ) {


        return `

            <div
                class="admin-visit-progress-icon admin-visit-progress-active"
                title="Visit in progress"
                aria-label="Visit in progress"
            >
                ◷
            </div>

        `;

    }



    return "";

}

// ========================================
// WALK SERVICE CHECK
// ========================================

function isWalkingService(
    visit
) {


    const serviceType =
        String(
            visit?.service_type ||
            ""
        )
            .trim()
            .toLowerCase();


    const serviceName =
        String(
            visit?.service_name ||
            ""
        )
            .trim()
            .toLowerCase();


    // ========================================
    // PRIMARY SERVICE TYPE CHECK
    // ========================================
    //
    // Only actual Dog Walking services should
    // use GPS walk tracking.
    //
    // Drop-In Visits, Pet Sitting, Boarding,
    // Meet & Greets, and other services must
    // never expose Start Walk.
    // ========================================

    if (
        serviceType ===
            "dog walking" ||
        serviceType ===
            "dog_walking"
    ) {

        return true;

    }


    // ========================================
    // LEGACY SERVICE NAME FALLBACK
    // ========================================
    //
    // Older visits may not have service_type.
    // Only use this fallback when the name
    // clearly identifies Dog Walking.
    // ========================================

    if (
        !serviceType &&
        (
            serviceName.startsWith(
                "dog walking"
            ) ||
            serviceName ===
                "dog walk"
        )
    ) {

        return true;

    }


    return false;

}


// ========================================
// GET VISIT WALK
// ========================================

function getVisitWalk(
    visitId
) {


    return (

        allVisitWalks.find(

            walk =>

                Number(
                    walk.visit_id
                ) ===
                Number(
                    visitId
                )

        ) ||
        null

    );

}


// ========================================
// FORMAT WALK DURATION
// ========================================

function formatWalkDuration(
    seconds
) {


    const safeSeconds =
        Math.max(

            0,

            Number(
                seconds ||
                0
            )

        );


    const hours =
        Math.floor(
            safeSeconds /
            3600
        );


    const minutes =
        Math.floor(
            (
                safeSeconds %
                3600
            ) /
            60
        );


    const remainingSeconds =
        Math.floor(
            safeSeconds %
            60
        );


    return [

        hours,
        minutes,
        remainingSeconds

    ]
        .map(

            value =>
                String(
                    value
                )
                    .padStart(
                        2,
                        "0"
                    )

        )
        .join(":");

}


// ========================================
// ADMIN VISIT PROGRESS SECTION
// ========================================

function buildAdminVisitProgressSection(
    visit,
    progress
) {


    const walkingService =
        isWalkingService(
            visit
        );


    const walk =
        walkingService

            ? getVisitWalk(
                visit.id
            )

            : null;


    // ========================================
    // COMPLETED VISIT
    // ========================================
    
    if (
        progress.state ===
        "completed"
    ) {
    
    
        const checkedIn =
            formatVisitTimestamp(
                progress.checkedInAt
            );
    
    
        const completed =
            formatVisitTimestamp(
                progress.completedAt
            );
    
    
        const durationText =
            progress.minutes !==
            null
    
                ? `${progress.minutes} total ${
                    progress.minutes ===
                    1
    
                        ? "minute"
    
                        : "minutes"
                }`
    
                : "Duration unavailable";
    
    
        const existingReport =
            allVisitReports.find(
    
                report =>
    
                    Number(
                        report.visit_id
                    ) ===
                    Number(
                        visit.id
                    )
    
            );
    
    
        const meetAndGreet =
            isMeetAndGreetService(
                visit
            );

        // Finished on this phone and still waiting to upload.
        const visitSavedOnPhone =
            loadPendingVisitFinish(
                visit.id
            );

        const walkSavedOnPhone =
            walkingService && walk
                ? loadPendingWalkFinish(
                    walk.id
                )
                : null;
    
    
        // ========================================
        // COMPLETED WALK STATS
        // ========================================
    
        let completedWalkStats =
            "";
    
    
        if (
            walkingService &&
            (
                walk?.status ===
                "completed" ||
                walkSavedOnPhone
            )
        ) {

            const walkStats =
                walkSavedOnPhone ||
                walk;
    
    
            const walkDuration =
                formatWalkDuration(
                    Number(
                        walkStats.duration_seconds || 0
                    )
                );
    
    
            const walkMiles =
                (
                    Number(
                        walkStats.distance_meters || 0
                    ) /
                    1609.344
                ).toFixed(
                    2
                );
    
    
            const walkPointCount =
                Number(
                    walkStats.point_count || 0
                );
    
    
            completedWalkStats = `
    
                <div class="admin-visit-progress-copy">
    
    
                    <strong>
                        ${walkSavedOnPhone ? "🐾 Walk Saved" : "🐾 Walk Complete"}
                    </strong>
    
    
                    <span>
                        ${escapeHtml(
                            walkDuration
                        )}
    
                        •
    
                        ${walkMiles} mi
    
                        •
    
                        ${walkPointCount}
                        GPS ${
                            walkPointCount ===
                            1
    
                                ? "point"
                                : "points"
                        }
                    </span>

                    ${walkSavedOnPhone ? "<span>Saved on this phone • Waiting to sync</span>" : ""}
    
    
                </div>
    
            `;
    
        }
    
    
        return `
    
            <div class="admin-visit-progress admin-visit-progress-finished">
    
    
                <div class="admin-visit-progress-copy">
    
    
                    <strong>
                        ✓ Visit Complete
                    </strong>
    
    
                    <span>
    
                        ${escapeHtml(
    
                            checkedIn &&
                            completed
    
                                ? `${checkedIn} – ${completed} • ${durationText}`
    
                                : durationText
                        )}
                    </span>

                    ${visitSavedOnPhone ? "<span>Saved on this phone • Waiting to sync</span>" : ""}
    
    
                </div>
    
    
                ${completedWalkStats}
    
    
                <div class="admin-completed-visit-actions">
    
    
                    ${
                        !meetAndGreet &&
                        (existingReport || !isAdminPetSittingService(visit))
    
                            ? `
    
                                <button
                                    type="button"
                                    class="primary-button admin-visit-report-button"
                                    data-visit-report-open="${visit.id}"
                                >
                                    ${
                                        existingReport
    
                                            ? "Edit Visit Report"
    
                                            : "Add Visit Report"
                                    }
                                </button>
    
    
                                ${
                                    existingReport
    
                                        ? `
                                            <button
                                                type="button"
                                                class="secondary-button admin-visit-report-preview-button"
                                                data-admin-client-report-view="${visit.id}"
                                            >
                                                View Client Report
                                            </button>
                                        `
    
                                        : ""
                                }
    
                            `
    
                            : ""
                    }
    
    
                    ${
                        visitSavedOnPhone || walkSavedOnPhone
                            ? `
                                <button
                                    type="button"
                                    class="secondary-button admin-visit-action-button"
                                    data-visit-action="sync-visit"
                                    data-visit-id="${visit.id}"
                                >
                                    Retry Sync
                                </button>
                            `
                            : ""
                    }

                    <button
                        type="button"
                        class="secondary-button admin-reopen-visit-button"
                        data-visit-action="reopen"
                        data-visit-id="${visit.id}"
                    >
                        Reopen Visit
                    </button>
    
    
                </div>
    
    
            </div>
    
    
            ${
                !meetAndGreet
    
                    ? `
    
                        <div
                            id="admin-visit-report-${visit.id}"
                            class="admin-visit-report-mount"
                        ></div>
    
                    `
    
                    : ""
            }
    
        `;
    
    }
    
    
    // ========================================
    // CHECKED IN
    // ========================================
    
    if (
        progress.state ===
        "checked_in"
    ) {
    
    
        const checkedIn =
            formatVisitTimestamp(
                progress.checkedInAt
            );
    
    
        // ========================================
        // VISIT SAVED LOCALLY / WAITING TO SYNC
        // ========================================
    
        const pendingVisitFinish =
            loadPendingVisitFinish(
                visit.id
            );
    
    
        if (
            pendingVisitFinish
        ) {
    
    
            const pendingCompleted =
                formatVisitTimestamp(
                    pendingVisitFinish
                        .completed_at
                );
    
    
            const pendingCheckedIn =
                formatVisitTimestamp(
                    pendingVisitFinish
                        .checked_in_at
                );
    
    
            const pendingDurationMinutes =
                Math.max(
    
                    0,
    
                    Math.round(
    
                        (
                            new Date(
                                pendingVisitFinish
                                    .completed_at
                            ).getTime() -
    
                            new Date(
                                pendingVisitFinish
                                    .checked_in_at
                            ).getTime()
                        ) /
    
                        60000
    
                    )
    
                );
    
    
            return `
    
                <div class="admin-visit-progress admin-visit-progress-live">
    
    
                    <div class="admin-visit-progress-copy">
    
    
                        <strong>
                            ✓ Visit Saved
                        </strong>
    
    
                        <span>
                            ${escapeHtml(
    
                                pendingCheckedIn &&
                                pendingCompleted
    
                                    ? `${pendingCheckedIn} – ${pendingCompleted} • ${pendingDurationMinutes} total ${
                                        pendingDurationMinutes ===
                                        1
    
                                            ? "minute"
    
                                            : "minutes"
                                    }`
    
                                    : "Visit completion saved"
    
                            )}
                        </span>
    
    
                        <span>
                            Saved on this phone • Waiting to sync
                        </span>
    
    
                    </div>
    
    
                    <div class="admin-completed-visit-actions">
    
    
                        <button
                            type="button"
                            class="primary-button admin-visit-action-button"
                            data-visit-action="sync-visit"
                            data-visit-id="${visit.id}"
                        >
                            Retry Sync
                        </button>
    
    
                    </div>
    
    
                </div>
    
            `;
    
        }


        // ========================================
        // WALK CURRENTLY RUNNING
        // ========================================

        if (
            walkingService &&
            walk?.status ===
            "in_progress"
        ) {


            // ========================================
            // WALK SAVED LOCALLY / WAITING TO SYNC
            // ========================================
            
            const pendingFinish =
                loadPendingWalkFinish(
                    walk.id
                );
            
            
            if (
                pendingFinish
            ) {
            
            
                const pendingMiles =
                    Number(
                        pendingFinish
                            .distance_meters ||
                        0
                    ) /
                    1609.344;
            
            
                const pendingPointCount =
                    Number(
                        pendingFinish
                            .point_count ||
                        0
                    );
            
            
                return `
            
                    <div class="admin-visit-progress admin-visit-progress-live">
            
            
                        <div class="admin-visit-progress-copy">
            
            
                            <strong>
                                ✓ Walk Saved
                            </strong>
            
            
                            <span>
                                ${escapeHtml(
                                    formatWalkDuration(
                                        Number(
                                            pendingFinish
                                                .duration_seconds ||
                                            0
                                        )
                                    )
                                )}
            
                                •
            
                                ${pendingMiles.toFixed(
                                    2
                                )} mi
                            </span>
            
            
                            <span>
                                ${pendingPointCount}
                                GPS ${
                                    pendingPointCount ===
                                    1
            
                                        ? "point"
            
                                        : "points"
                                }
                            </span>
            
            
                            <span>
                                Saved on this phone • Waiting to sync
                            </span>
            
            
                        </div>
            
            
                        <div class="admin-completed-visit-actions">
            
            
                            <button
                                type="button"
                                class="primary-button admin-visit-action-button"
                                data-visit-action="finish"
                                data-visit-id="${visit.id}"
                            >
                                Finish Visit
                            </button>
            
            
                            <button
                                type="button"
                                class="secondary-button admin-visit-action-button"
                                data-visit-action="sync-walk"
                                data-visit-id="${visit.id}"
                            >
                                Retry Sync
                            </button>
            
            
                        </div>
            
            
                    </div>
            
                `;
            
            }


            // ========================================
            // ACTIVE WALK
            // ========================================
            
            const startedAt =
                formatVisitTimestamp(
                    walk.started_at
                );
            
            
            const elapsedSeconds =
                Math.max(
            
                    0,
            
                    Math.floor(
            
                        (
                            Date.now() -
                            new Date(
                                walk.started_at
                            ).getTime()
                        ) /
                        1000
            
                    )
            
                );
            
            
            const gpsActive =
                isWalkGpsTracking(
                    walk.id
                );
            
            
            return `
            
                <div class="admin-visit-progress admin-visit-progress-live">
            
            
                    <div class="admin-visit-progress-copy">
            
            
                        <strong>
                            🐾 Walk In Progress
                        </strong>
            
            
                        ${
                            checkedIn
            
                                ? `
                                    <span>
                                        Visit checked in at ${escapeHtml(
                                            checkedIn
                                        )}
                                    </span>
                                `
            
                                : ""
                        }
            
            
                        <span>
                            ${
                                startedAt
            
                                    ? `Walk started at ${escapeHtml(
                                        startedAt
                                    )}`
            
                                    : "Walk tracking active"
                            }
                        </span>
            
            
                        <span>
            
                            <span
                                id="admin-walk-duration-${visit.id}"
                            >
                                ${escapeHtml(
                                    formatWalkDuration(
                                        elapsedSeconds
                                    )
                                )}
                            </span>
            
                            •
            
                            <span
                                id="admin-walk-distance-${visit.id}"
                            >
                                ${(
                                    Number(
                                        walk.distance_meters ||
                                        0
                                    ) /
                                    1609.344
                                ).toFixed(2)}
                                mi
                            </span>
            
                        </span>
            
            
                        <span
                            id="admin-walk-points-${visit.id}"
                        >
                            ${Number(
                                walk.point_count ||
                                0
                            )}
                            GPS ${
                                Number(
                                    walk.point_count ||
                                    0
                                ) ===
                                1
            
                                    ? "point"
            
                                    : "points"
                            }
                        </span>
            
            
                        ${
                            gpsActive
            
                                ? `
                                    <span>
                                        GPS tracking active
                                    </span>
                                `
            
                                : `
                                    <span>
                                        GPS tracking paused on this device
                                    </span>
                                `
                        }
            
            
                    </div>
            
            
                    <div class="admin-completed-visit-actions">
            
            
                        ${
                            !gpsActive
            
                                ? `
                                    <button
                                        type="button"
                                        class="primary-button admin-visit-action-button"
                                        data-visit-action="resume-walk-gps"
                                        data-visit-id="${visit.id}"
                                    >
                                        Resume GPS
                                    </button>
                                `
            
                                : ""
                        }
            
            
                        <button
                            type="button"
                            class="${
                                gpsActive
                                    ? "primary-button"
                                    : "secondary-button"
                            } admin-visit-action-button"
                            data-visit-action="finish-walk"
                            data-visit-id="${visit.id}"
                        >
                            Finish Walk
                        </button>
            
            
                    </div>
            
            
                </div>
            `;
            
            }
            
            
            // ========================================
            // WALK FINISHED / VISIT STILL OPEN
            // ========================================
            
            if (
                walkingService &&
                walk?.status ===
                "completed"
            ) {
            
            
                const miles =
                    (
                        Number(
                            walk.distance_meters ||
                            0
                        ) /
                        1609.344
                    )
                        .toFixed(
                            2
                        );
            
            
                return `
            
                    <div class="admin-visit-progress admin-visit-progress-live">
            
            
                        <div class="admin-visit-progress-copy">
            
            
                            <strong>
                                ✓ Walk Complete
                            </strong>
            
            
                            ${
                                checkedIn
            
                                    ? `
                                        <span>
                                            Visit checked in at ${escapeHtml(
                                                checkedIn
                                            )}
                                        </span>
                                    `
            
                                    : ""
                            }
            
            
                            <span>
                                ${escapeHtml(
                                    formatWalkDuration(
                                        walk.duration_seconds
                                    )
                                )}
                                •
                                ${miles}
                                mi
                            </span>
            
            
                            <span>
                                Visit is still in progress.
                            </span>
            
            
                        </div>
            
            
                        <button
                            type="button"
                            class="primary-button admin-visit-action-button admin-finish-visit-button"
                            data-visit-action="finish"
                            data-visit-id="${visit.id}"
                        >
                            Finish Visit
                        </button>
            
            
                    </div>
            
                `;
            
            }
            
            
            // ========================================
            // CHECKED-IN WALK NOT STARTED
            // ========================================

        if (
            walkingService
        ) {


            return `

                <div class="admin-visit-progress admin-visit-progress-live">


                    <div class="admin-visit-progress-copy">


                        <strong>
                            Visit In Progress
                        </strong>


                        <span>

                            Checked in${

                                checkedIn

                                    ? ` at ${escapeHtml(
                                        checkedIn
                                    )}`

                                    : ""

                            }

                        </span>


                    </div>


                    <div class="admin-completed-visit-actions">


                        <button
                            type="button"
                            class="primary-button admin-visit-action-button"
                            data-visit-action="start-walk"
                            data-visit-id="${visit.id}"
                        >
                            Start Walk
                        </button>


                        <button
                            type="button"
                            class="secondary-button admin-visit-action-button admin-finish-visit-button"
                            data-visit-action="finish"
                            data-visit-id="${visit.id}"
                        >
                            Finish Visit
                        </button>

                    <button
                        type="button"
                        class="secondary-button admin-visit-action-button admin-visit-undo-check-in-button"
                        data-visit-action="undo-check-in"
                        data-visit-id="${visit.id}"
                    >
                        Undo Check-In
                    </button>

                    </div>

                </div>

            `;

        }


        // ========================================
        // NORMAL NON-WALK SERVICE
        // ========================================

        return `

            <div class="admin-visit-progress admin-visit-progress-live">


                <div class="admin-visit-progress-copy">


                    <strong>
                        Visit In Progress
                    </strong>


                    <span>

                        Checked in${

                            checkedIn

                                ? ` at ${escapeHtml(
                                    checkedIn
                                )}`

                                : ""

                        }

                    </span>


                </div>


                <button
                    type="button"
                    class="primary-button admin-visit-action-button admin-finish-visit-button"
                    data-visit-action="finish"
                    data-visit-id="${visit.id}"
                >
                    Finish Visit
                </button>

                    <button
                        type="button"
                        class="secondary-button admin-visit-action-button admin-visit-undo-check-in-button"
                        data-visit-action="undo-check-in"
                        data-visit-id="${visit.id}"
                    >
                        Undo Check-In
                    </button>

            </div>

        `;

    }


    // ========================================
    // NOT STARTED
    // ========================================

    // Not until the visit's day.
    if (
        isFutureVisitDate(
            visit.visit_date
        )
    ) {

        return `
            <div class="admin-visit-progress admin-visit-progress-ready">
                <div class="admin-visit-progress-copy">
                    <strong>
                        Visit Not Started
                    </strong>
                    <span>
                        This visit is for ${escapeHtml(formatVisitDayName(visit.visit_date))}. You can check in that day.
                    </span>
                </div>
                <button
                    type="button"
                    class="primary-button admin-visit-action-button admin-check-in-button"
                    data-visit-action="check-in"
                    data-visit-id="${visit.id}"
                    disabled
                    aria-disabled="true"
                >
                    Check In on ${escapeHtml(formatVisitDayName(visit.visit_date).replace(/^[A-Za-z]+, /, ""))}
                </button>
            </div>
        `;

    }

    return `

        <div class="admin-visit-progress admin-visit-progress-ready">


            <div class="admin-visit-progress-copy">


                <strong>
                    Visit Not Started
                </strong>


                <span>
                    Check in when you begin servicing this pet.
                </span>


            </div>


            <button
                type="button"
                class="primary-button admin-visit-action-button admin-check-in-button"
                data-visit-action="check-in"
                data-visit-id="${visit.id}"
            >
                Check In
            </button>


        </div>

    `;

}

// ========================================
// OPEN VISIT REPORT
// ========================================

async function openAdminVisitReport(
    visitId
) {


    const visit =
        allVisits.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    visitId
                )
        );


    if (
        !visit
    ) {

        return;

    }


    const mount =
        document.getElementById(
            `admin-visit-report-${visitId}`
        );


    if (
        !mount
    ) {

        return;

    }


    if (
        activeVisitReportVisitId ===
        visitId &&
        mount.innerHTML.trim()
    ) {


        closeAdminVisitReport();

        return;

    }


    closeAdminVisitReport();


    activeVisitReportVisitId =
        visitId;


    pendingVisitReportPhotos =
        [];


    activeVisitReportMedia =
        [];


    mount.innerHTML =
        `
            <div class="admin-visit-report-loading">
                Loading visit report...
            </div>
        `;


    const existingReport =
        allVisitReports.find(
            report =>
                Number(
                    report.visit_id
                ) ===
                Number(
                    visitId
                )
        ) ||
        null;


    // ========================================
    // LOAD EXISTING PET CARE
    // ========================================

    let existingPetCare =
        [];


    if (
        existingReport?.id
    ) {


        const {
            data: petCare,
            error: petCareError
        } =
            await supabaseClient
                .from(
                    "visit_report_pet_care"
                )
                .select(
                    "visit_report_id, pet_id, fed, fresh_water, pee, poop, created_at, updated_at"
                )
                .eq(
                    "visit_report_id",
                    existingReport.id
                );


        if (
            petCareError
        ) {


            console.error(
                "Visit report pet care error:",
                petCareError
            );


            mount.innerHTML =
                `
                    <div class="admin-visit-report-error">
                        We couldn't load this visit report.
                    </div>
                `;


            return;

        }


        existingPetCare =
            petCare ||
            [];

    }


    // ========================================
    // LOAD EXISTING VISIT MEDIA
    // ========================================

    const {
        data: media,
        error: mediaError
    } =
        await supabaseClient
            .from(
                "visit_photos"
            )
            .select(
                "id, visit_id, storage_path, photo_type, caption, sort_order, created_at"
            )
            .eq(
                "visit_id",
                visitId
            )
            .order(
                "sort_order",
                {
                    ascending:
                        true
                }
            )
            .order(
                "created_at",
                {
                    ascending:
                        true
                }
            );


    if (
        mediaError
    ) {


        console.error(
            "Visit report media error:",
            mediaError
        );


        mount.innerHTML =
            `
                <div class="admin-visit-report-error">
                    We couldn't load this visit report.
                </div>
            `;


        return;

    }


    activeVisitReportMedia =
        media ||
        [];


    const mediaWithUrls =
        await Promise.all(

            activeVisitReportMedia.map(
                async item => {


                    const {
                        data,
                        error
                    } =
                        await supabaseClient
                            .storage
                            .from(
                                VISIT_MEDIA_BUCKET
                            )
                            .createSignedUrl(
                                item.storage_path,
                                3600
                            );


                    return {

                        ...item,

                        signed_url:
                            error
                                ? null
                                : data?.signedUrl ||
                                  null

                    };

                }
            )

        );


    activeVisitReportMedia =
        mediaWithUrls;


    // ========================================
    // RENDER VISIT REPORT FORM
    // ========================================

    renderAdminVisitReportForm(
        visit,
        existingReport,
        existingPetCare
    );


    // ========================================
    // LOAD AUTOMATIC WALK ROUTE
    // ========================================

    await loadAdminWalkRouteMap(
        visit.id
    );

}

// ========================================
// CLOSE VISIT REPORT
// ========================================

function closeAdminVisitReport() {


    if (
        activeVisitReportVisitId
    ) {


        const mount =
            document.getElementById(
                `admin-visit-report-${activeVisitReportVisitId}`
            );


        if (
            mount
        ) {

            mount.innerHTML =
                "";

        }

    }


    activeVisitReportVisitId =
        null;


    pendingVisitReportPhotos =
        [];


    activeVisitReportMedia =
        [];

}


// ========================================
// OPEN CLIENT REPORT PREVIEW
// ========================================

async function openAdminClientVisitReportPreview(
    visitId
) {

    const visit =
        allVisits.find(
            item =>
                Number(item.id) === Number(visitId)
        );

    const mount =
        document.getElementById(
            `admin-visit-report-${visitId}`
        );

    if (
        !visit ||
        !mount
    ) {

        return;

    }

    closeAdminVisitReport();

    activeVisitReportVisitId =
        visitId;

    mount.innerHTML = `
        <div class="admin-visit-report-loading">
            Loading client report preview...
        </div>
    `;

    const loadingElement =
        mount.firstElementChild;

    const isCurrentPreview = () =>
        mount.isConnected &&
        mount.firstElementChild === loadingElement &&
        Number(activeVisitReportVisitId) === Number(visitId);

    try {

        const report =
            allVisitReports.find(
                item =>
                    Number(item.visit_id) === Number(visitId)
            ) ||
            null;

        if (
            !report
        ) {

            mount.innerHTML = `
                <div class="admin-visit-report-error">
                    No visit report has been added yet.
                </div>
            `;

            return;

        }

        const [
            petCareResult,
            mediaResult,
            walkResult
        ] =
            await Promise.all([

                supabaseClient
                    .from("visit_report_pet_care")
                    .select(
                        "visit_report_id, pet_id, fed, fresh_water, pee, poop"
                    )
                    .eq("visit_report_id", report.id),

                supabaseClient
                    .from("visit_photos")
                    .select(
                        "id, visit_id, storage_path, photo_type, caption, sort_order, created_at"
                    )
                    .eq("visit_id", visitId)
                    .order(
                        "sort_order",
                        { ascending: true }
                    )
                    .order(
                        "created_at",
                        { ascending: true }
                    ),

                supabaseClient
                    .from("visit_walks")
                    .select(
                        "id, visit_id, status, started_at, ended_at, duration_seconds, distance_meters"
                    )
                    .eq("visit_id", visitId)
                    .eq("status", "completed")
                    .maybeSingle()

            ]);

        if (petCareResult.error) {
            throw petCareResult.error;
        }

        if (mediaResult.error) {
            throw mediaResult.error;
        }

        if (walkResult.error) {
            throw walkResult.error;
        }

        if (
            !isCurrentPreview()
        ) {

            return;

        }

        const completedWalk =
            walkResult.data ||
            null;

        let walkPoints =
            [];

        if (
            completedWalk
        ) {

            const {
                data,
                error
            } =
                await supabaseClient
                    .from("visit_walk_points")
                    .select(
                        "sequence_number, latitude, longitude, recorded_at"
                    )
                    .eq("walk_id", completedWalk.id)
                    .order(
                        "sequence_number",
                        { ascending: true }
                    );

            if (
                error
            ) {

                throw error;

            }

            walkPoints =
                data ||
                [];

        }

        const mediaWithUrls =
            await Promise.all(
                (mediaResult.data || [])
                    .map(
                        async item => {

                            const {
                                data,
                                error
                            } =
                                await supabaseClient
                                    .storage
                                    .from(VISIT_MEDIA_BUCKET)
                                    .createSignedUrl(
                                        item.storage_path,
                                        3600
                                    );

                            return {
                                ...item,
                                signed_url:
                                    error
                                        ? null
                                        : data?.signedUrl || null
                            };

                        }
                    )
            );

        if (
            !isCurrentPreview()
        ) {

            return;

        }

        renderAdminClientVisitReportPreview(
            mount,
            visit,
            report,
            petCareResult.data || [],
            mediaWithUrls,
            completedWalk,
            walkPoints
        );

        if (
            completedWalk &&
            walkPoints.length >= 2
        ) {

            const mapElement =
                document.getElementById(
                    `admin-client-walk-route-map-${visitId}`
                );

            if (
                mapElement &&
                window.google?.maps
            ) {

                renderAdminGoogleWalkRoute(
                    mapElement,
                    walkPoints
                );

            }

        }

    } catch (
        error
    ) {

        console.error(
            "Admin client report preview error:",
            error
        );

        if (
            isCurrentPreview()
        ) {

            mount.innerHTML = `
                <div class="admin-visit-report-error">
                    We couldn't load the client report preview.
                </div>
            `;

        }

    }

}

// ========================================
// RENDER CLIENT REPORT PREVIEW
// ========================================

function renderAdminClientVisitReportPreview(
    mount,
    visit,
    report,
    petCare,
    media,
    completedWalk,
    walkPoints
) {

    const pets =
        getAdminPetsForVisit(visit);

    const petNames =
        pets
            .map(pet => pet.name || "Pet")
            .join(" & ") ||
        "Visit Report";

    const checkedIn =
        visit.checked_in_at
            ? formatVisitTimestamp(visit.checked_in_at)
            : "Not recorded";

    const completed =
        visit.completed_at
            ? formatVisitTimestamp(visit.completed_at)
            : "Not recorded";

    const visitMinutes =
        getVisitDurationMinutes(visit);

    const careFields = [
        ["fed", "Fed"],
        ["fresh_water", "Fresh water"],
        ["pee", "Pee"],
        ["poop", "Poop"]
    ];

    const careHtml =
        pets.map(pet => {

            const savedCare =
                petCare.find(
                    item =>
                        Number(item.pet_id) ===
                        Number(pet.id)
                );

            const care =
                savedCare ||
                (pets.length === 1 ? report : {});

            return `
                <div class="admin-preview-pet">

                    <h6>${escapeHtml(pet.name || "Pet")}</h6>

                    <div class="admin-preview-care">
                        ${
                            careFields.map(([field, label]) => `
                                <span
                                    class="admin-preview-badge ${
                                        care[field]
                                            ? "is-complete"
                                            : "is-unmarked"
                                    }"
                                >
                                    ${care[field] ? "✓" : "—"}
                                    ${label}
                                </span>
                            `).join("")
                        }
                    </div>

                </div>
            `;

        }).join("");

    const renderPhotos =
        items => `
            <div class="admin-preview-gallery">
                ${
                    items.map(item => {

                        if (!item.signed_url) {
                            return `
                                <div class="admin-preview-photo-missing">
                                    Photo unavailable
                                </div>
                            `;
                        }

                        const url =
                            escapeHtml(item.signed_url);

                        const caption =
                            escapeHtml(item.caption || "");

                        return `
                            <figure class="admin-preview-photo">

                                <a
                                    href="${url}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="Open full-size photo"
                                >
                                    <img
                                        src="${url}"
                                        alt="${caption || "Visit photo"}"
                                        loading="lazy"
                                    >
                                </a>

                                ${
                                    caption
                                        ? `<figcaption>${caption}</figcaption>`
                                        : ""
                                }

                            </figure>
                        `;

                    }).join("")
                }
            </div>
        `;

    const visitPhotos =
        media.filter(
            item => item.photo_type === "visit"
        );

    const routePhotos =
        media.filter(
            item => item.photo_type === "route"
        );

    const walkHtml =
        completedWalk || routePhotos.length
            ? `
                <section class="admin-preview-section">

                    <h6 class="admin-preview-title">
                        Walk summary
                    </h6>

                    ${
                        completedWalk
                            ? `
                                <div class="admin-preview-walk-stats">

                                    <span>
                                        <small>Walking time</small>
                                        <strong>
                                            ${escapeHtml(
                                                formatWalkDuration(
                                                    Number(
                                                        completedWalk.duration_seconds || 0
                                                    )
                                                )
                                            )}
                                        </strong>
                                    </span>

                                    <span>
                                        <small>Distance</small>
                                        <strong>
                                            ${
                                                (
                                                    Number(
                                                        completedWalk.distance_meters || 0
                                                    ) / 1609.344
                                                ).toFixed(2)
                                            } mi
                                        </strong>
                                    </span>

                                </div>

                                ${
                                    walkPoints.length >= 2
                                        ? `
                                            <div
                                                id="admin-client-walk-route-map-${visit.id}"
                                                class="admin-preview-map"
                                            >
                                                <p class="admin-preview-help">
                                                    Route map unavailable until Google Maps loads.
                                                </p>
                                            </div>
                                        `
                                        : `
                                            <p class="admin-preview-help">
                                                No recorded route available.
                                            </p>
                                        `
                                }
                            `
                            : ""
                    }

                    ${
                        routePhotos.length
                            ? renderPhotos(routePhotos)
                            : ""
                    }

                </section>
            `
            : "";

    mount.innerHTML = `
        <div class="admin-client-report-preview">

            <header class="admin-preview-header">

                <div>
                    <span class="admin-preview-eyebrow">
                        Visit report
                    </span>

                    <h5>${escapeHtml(petNames)}</h5>

                    <p>Care updates from this visit</p>
                </div>

                <button
                    type="button"
                    class="admin-preview-close"
                    data-visit-report-close
                    aria-label="Close visit report"
                >
                    ×
                </button>

            </header>

            <div class="admin-preview-body">

                <div class="admin-preview-times">

                    <div>
                        <span>Checked in</span>
                        <strong>${escapeHtml(checkedIn)}</strong>
                    </div>

                    <div>
                        <span>Completed</span>
                        <strong>${escapeHtml(completed)}</strong>
                    </div>

                    <div>
                        <span>Total visit</span>
                        <strong>
                            ${
                                visitMinutes !== null
                                    ? `${visitMinutes} min`
                                    : "Not recorded"
                            }
                        </strong>
                    </div>

                </div>

                <section class="admin-preview-section">

                    <h6 class="admin-preview-title">
                        Care updates
                    </h6>

                    ${careHtml || "<p>No pets linked to this visit.</p>"}

                    <p class="admin-preview-help">
                        ✓ Completed · — Not marked
                    </p>

                </section>

                <section class="admin-preview-section">

                    <h6 class="admin-preview-title">
                        Visit notes
                    </h6>

                    <p class="admin-preview-notes">${escapeHtml(
                        report.notes || "No notes added."
                    )}</p>

                </section>

                ${
                    visitPhotos.length
                        ? `
                            <section class="admin-preview-section">

                                <div class="admin-preview-section-heading">
                                    <h6 class="admin-preview-title">
                                        Visit photos
                                    </h6>
                                    <span>${visitPhotos.length} photos</span>
                                </div>

                                <p class="admin-preview-help">
                                    Tap a photo to open full size.
                                </p>

                                ${renderPhotos(visitPhotos)}

                            </section>
                        `
                        : ""
                }

                ${walkHtml}

            </div>

        </div>
    `;

}

// ========================================
// LOAD WALK ROUTE MAP
// ========================================

async function loadAdminWalkRouteMap(
    visitId
) {


    const walk =
        getVisitWalk(
            visitId
        );


    if (
        !walk ||
        walk.status !==
        "completed"
    ) {

        return;

    }


    const mapElement =
        document.getElementById(
            `admin-walk-route-map-${visitId}`
        );


    if (
        !mapElement
    ) {

        return;

    }


    try {


        // ========================================
        // LOAD RECORDED GPS POINTS
        // ========================================

        const {
            data: walkPoints,
            error: walkPointsError
        } =
            await supabaseClient
                .from(
                    "visit_walk_points"
                )
                .select(
                    "sequence_number, latitude, longitude, recorded_at"
                )
                .eq(
                    "walk_id",
                    walk.id
                )
                .order(
                    "sequence_number",
                    {
                        ascending:
                            true
                    }
                );


        if (
            walkPointsError
        ) {

            throw walkPointsError;

        }


        if (
            !walkPoints ||
            walkPoints.length <
            2
        ) {

            mapElement.innerHTML =
                `

                    <div class="admin-walk-route-map-empty">

                        <strong>
                            Walk Route
                        </strong>

                        <span>
                            Not enough GPS data was recorded to draw this route.
                        </span>

                    </div>

                `;


            return;

        }


        // ========================================
        // GOOGLE MAPS AVAILABLE
        // ========================================

        if (
            window.google &&
            google.maps
        ) {

            renderAdminGoogleWalkRoute(
                mapElement,
                walkPoints
            );


            return;

        }


        // ========================================
        // GOOGLE MAPS NOT LOADED
        // ========================================

        mapElement.innerHTML =
            `

                <div class="admin-walk-route-map-empty">

                    <strong>
                        Walk Route
                    </strong>

                    <span>
                        Google Maps is not loaded yet.
                    </span>

                </div>

            `;


    } catch (
        error
    ) {


        console.error(
            "Walk route map error:",
            error
        );


        mapElement.innerHTML =
            `

                <div class="admin-walk-route-map-empty">

                    <strong>
                        Walk Route
                    </strong>

                    <span>
                        We couldn't load the recorded route.
                    </span>

                </div>

            `;

    }

}


// ========================================
// RENDER GOOGLE WALK ROUTE
// ========================================

function renderAdminGoogleWalkRoute(
    mapElement,
    walkPoints
) {


    const path =
        walkPoints.map(
            point => ({

                lat:
                    Number(
                        point.latitude
                    ),

                lng:
                    Number(
                        point.longitude
                    )

            })
        );


    const firstPoint =
        path[0];


    const lastPoint =
        path[
            path.length -
            1
        ];


    // ========================================
    // CREATE MAP
    // ========================================

    const map =
        new google.maps.Map(
            mapElement,
            {

                center:
                    firstPoint,

                zoom:
                    17,

                mapTypeControl:
                    false,

                streetViewControl:
                    false,

                fullscreenControl:
                    true,

                gestureHandling:
                    "cooperative"

            }
        );


    // ========================================
    // DRAW EXACT RECORDED GPS ROUTE
    // ========================================

    const routeLine =
        new google.maps.Polyline({

            path:
                path,

            geodesic:
                true,

            strokeColor:
                "#2890df",

            strokeOpacity:
                1,

            strokeWeight:
                5

        });


    routeLine.setMap(
        map
    );


    // ========================================
    // START MARKER
    // ========================================

    new google.maps.Marker({

        position:
            firstPoint,

        map:
            map,

        title:
            "Walk Started",

        label: {
            text:
                "S",
            color:
                "#ffffff",
            fontWeight:
                "700"
        },

        icon: {

            path:
                google.maps.SymbolPath.CIRCLE,

            scale:
                10,

            fillColor:
                "#22a06b",

            fillOpacity:
                1,

            strokeColor:
                "#ffffff",

            strokeWeight:
                2

        }

    });


    // ========================================
    // FINISH MARKER
    // ========================================

    new google.maps.Marker({

        position:
            lastPoint,

        map:
            map,

        title:
            "Walk Finished",

        label: {
            text:
                "F",
            color:
                "#ffffff",
            fontWeight:
                "700"
        },

        icon: {

            path:
                google.maps.SymbolPath.CIRCLE,

            scale:
                10,

            fillColor:
                "#d94a4a",

            fillOpacity:
                1,

            strokeColor:
                "#ffffff",

            strokeWeight:
                2

        }

    });


    // ========================================
    // FIT MAP TO ENTIRE RECORDED ROUTE
    // ========================================

    const bounds =
        new google.maps.LatLngBounds();


    path.forEach(
        point => {

            bounds.extend(
                point
            );

        }
    );


    map.fitBounds(
        bounds,
        40
    );

}


// ========================================
// RENDER VISIT REPORT FORM
// ========================================

function renderAdminVisitReportForm(
    visit,
    report,
    existingPetCare = []
) {

    const mount =
        document.getElementById(
            `admin-visit-report-${visit.id}`
        );


    if (
        !mount
    ) {

        return;

    }


    const pets =
        getAdminPetsForVisit(
            visit
        );


    const walkingService =
        isWalkingService(
            visit
        );


    const petNameList =
        pets
            .map(
                pet =>
                    String(
                        pet.name ||
                        ""
                    ).trim()
            )
            .filter(
                Boolean
            );


    let petNames =
        "Pet";


    if (
        petNameList.length ===
        1
    ) {

        petNames =
            petNameList[0];

    }


    if (
        petNameList.length ===
        2
    ) {

        petNames =
            `${petNameList[0]} & ${petNameList[1]}`;

    }


    if (
        petNameList.length >
        2
    ) {

        petNames =
            `${petNameList
                .slice(
                    0,
                    -1
                )
                .join(
                    ", "
                )} & ${
                    petNameList[
                        petNameList.length -
                        1
                    ]
                }`;

    }


    const existingVisitPhotos =
        activeVisitReportMedia.filter(
            item =>
                item.photo_type ===
                "visit"
        );


    // ========================================
    // PER-PET CARE CARDS
    // ========================================

    const petCareHtml =
        pets.length

            ? pets
                .map(
                    pet => {


                        const savedCare =
                            existingPetCare.find(
                                item =>
                                    Number(
                                        item.pet_id
                                    ) ===
                                    Number(
                                        pet.id
                                    )
                            ) ||
                            null;


                        // ========================================
                        // LEGACY SINGLE-PET FALLBACK
                        // ========================================

                        const care =
                            savedCare ||
                            (
                                pets.length ===
                                1

                                    ? report ||
                                      {}

                                    : {}
                            );


                        return `
                            <div
                                class="admin-visit-pet-care-card"
                                data-pet-care-card
                                data-pet-id="${pet.id}"
                            >

                                <div class="admin-visit-pet-care-header">

                                    <strong>
                                        ${escapeHtml(
                                            pet.name ||
                                            "Pet"
                                        )}
                                    </strong>

                                    <span>
                                        Care Updates
                                    </span>

                                </div>


                                <div class="admin-visit-care-grid">


                                    <label class="admin-visit-care-option">

                                        <input
                                            type="checkbox"
                                            data-pet-care-field="fed"
                                            ${
                                                care.fed
                                                    ? "checked"
                                                    : ""
                                            }
                                        >

                                        <span>
                                            Fed
                                        </span>

                                    </label>


                                    <label class="admin-visit-care-option">

                                        <input
                                            type="checkbox"
                                            data-pet-care-field="fresh_water"
                                            ${
                                                care.fresh_water
                                                    ? "checked"
                                                    : ""
                                            }
                                        >

                                        <span>
                                            Fresh Water
                                        </span>

                                    </label>


                                    <label class="admin-visit-care-option">

                                        <input
                                            type="checkbox"
                                            data-pet-care-field="pee"
                                            ${
                                                care.pee
                                                    ? "checked"
                                                    : ""
                                            }
                                        >

                                        <span>
                                            Pee
                                        </span>

                                    </label>


                                    <label class="admin-visit-care-option">

                                        <input
                                            type="checkbox"
                                            data-pet-care-field="poop"
                                            ${
                                                care.poop
                                                    ? "checked"
                                                    : ""
                                            }
                                        >

                                        <span>
                                            Poop
                                        </span>

                                    </label>


                                </div>

                            </div>
                        `;

                    }
                )
                .join(
                    ""
                )

            : `
                <div class="admin-visit-report-help">
                    No pets are attached to this visit.
                </div>
            `;


    // ========================================
    // REPLACE LEGACY SHARED CARE GRID
    // AFTER FORM HTML IS MOUNTED
    // ========================================

    queueMicrotask(
        () => {


            const legacyCareGrid =
                mount.querySelector(
                    ".admin-visit-care-grid"
                );


            if (
                !legacyCareGrid
            ) {

                return;

            }


            legacyCareGrid.outerHTML =
                `
                    <div class="admin-visit-pet-care-list">
                        ${petCareHtml}
                    </div>
                `;

        }
    );


    // ========================================
    // AUTOMATIC WALK SUMMARY
    // ========================================

    const completedWalk =
        walkingService

            ? getVisitWalk(
                visit.id
            )

            : null;


    const hasCompletedWalk =
        walkingService &&
        completedWalk?.status ===
            "completed";


    const walkDuration =
        hasCompletedWalk

            ? formatWalkDuration(
                Number(
                    completedWalk
                        .duration_seconds ||
                    0
                )
            )

            : null;


    const walkMiles =
        hasCompletedWalk

            ? (
                Number(
                    completedWalk
                        .distance_meters ||
                    0
                ) /
                1609.344
            ).toFixed(
                2
            )

            : null;


    const walkStartedAt =
        hasCompletedWalk &&
        completedWalk.started_at

            ? new Date(
                completedWalk.started_at
            ).toLocaleTimeString(
                "en-US",
                {
                    hour:
                        "numeric",

                    minute:
                        "2-digit"
                }
            )

            : null;


    const walkEndedAt =
        hasCompletedWalk &&
        completedWalk.ended_at

            ? new Date(
                completedWalk.ended_at
            ).toLocaleTimeString(
                "en-US",
                {
                    hour:
                        "numeric",

                    minute:
                        "2-digit"
                }
            )

            : null;


    // ========================================
    // PHOTOS SECTION
    // ========================================

    const photosSectionHtml =
        `
            <div
                class="admin-visit-report-section admin-visit-report-photos-section"
            >


                <span class="admin-visit-report-label">
                    Photos
                </span>


                                                <p class="admin-visit-report-help">
                    Add photos from today's visit. The first one is the cover on your client's Home screen. Hold and drag a photo to change the order.
                </p>


                ${
                    existingVisitPhotos.length

                        ? `

                            <div class="admin-visit-existing-media">

                                ${existingVisitPhotos
                                    .map(
                                        item => `

                                            <div
                                                class="admin-visit-media-preview admin-visit-saved-media"
                                                data-saved-visit-media="${item.id}"
                                            >

                                                ${
                                                    item.signed_url

                                                        ? `

                                                            <img
                                                                src="${escapeHtml(
                                                                    item.signed_url
                                                                )}"
                                                                alt="Visit photo"
                                                            >

                                                        `

                                                        : `

                                                            <div class="admin-visit-media-missing">
                                                                Photo
                                                            </div>

                                                        `
                                                }


                                                                                                <button
                                                    type="button"
                                                    class="admin-visit-media-delete"
                                                    data-delete-visit-report-media="${item.id}"
                                                    aria-label="Delete visit photo"
                                                    title="Delete photo"
                                                >
                                                    ×
                                                </button>

                                                ${item === existingVisitPhotos[0] && item.signed_url && window.PisCover
                                                    ? window.PisCover.pillHtml(`data-adjust-visit-cover="${item.id}"`)
                                                    : ""}


                                            </div>

                                        `
                                    )
                                    .join(
                                        ""
                                    )}

                            </div>

                        `

                        : ""
                }


                <label class="admin-visit-media-upload-button">

                    + Add Photos

                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        hidden
                        data-visit-report-photos
                    >

                </label>


                <div
                    class="admin-visit-pending-media"
                    data-pending-visit-photos
                ></div>


            </div>
        `;


    // ========================================
    // WALK SUMMARY SECTION
    // ========================================

    const walkSummarySectionHtml =
        walkingService

            ? `

                <div
                    class="admin-visit-report-section admin-walk-summary-section"
                >


                    <div class="admin-walk-summary-heading">

                        <div>

                            <span class="admin-visit-report-label">
                                Walk Summary
                            </span>

                            <p class="admin-visit-report-help">
                                Automatically recorded by Paws in Stride.
                            </p>

                        </div>

                    </div>


                    ${
                        hasCompletedWalk

                            ? `

                                <div class="admin-walk-summary-card">


                                    <div class="admin-walk-summary-stats">


                                        <div class="admin-walk-summary-stat">

                                            <span class="admin-walk-summary-stat-label">
                                                Walk Time
                                            </span>

                                            <strong>
                                                ${escapeHtml(
                                                    walkDuration
                                                )}
                                            </strong>

                                        </div>


                                        <div class="admin-walk-summary-stat">

                                            <span class="admin-walk-summary-stat-label">
                                                Distance
                                            </span>

                                            <strong>
                                                ${escapeHtml(
                                                    walkMiles
                                                )} mi
                                            </strong>

                                        </div>


                                        <div class="admin-walk-summary-stat">

                                            <span class="admin-walk-summary-stat-label">
                                                Started
                                            </span>

                                            <strong>
                                                ${escapeHtml(
                                                    walkStartedAt ||
                                                    "—"
                                                )}
                                            </strong>

                                        </div>


                                        <div class="admin-walk-summary-stat">

                                            <span class="admin-walk-summary-stat-label">
                                                Finished
                                            </span>

                                            <strong>
                                                ${escapeHtml(
                                                    walkEndedAt ||
                                                    "—"
                                                )}
                                            </strong>

                                        </div>


                                    </div>


                                    <div
                                        class="admin-walk-route-map"
                                        id="admin-walk-route-map-${visit.id}"
                                        data-walk-route-map
                                        data-walk-id="${completedWalk.id}"
                                    >

                                        <div class="admin-walk-route-map-loading">

                                            <strong>
                                                🐾 Walk Route
                                            </strong>

                                            <span>
                                                Route map loading...
                                            </span>

                                        </div>

                                    </div>


                                    <div class="admin-walk-summary-branding">

                                        <span>
                                            🐾
                                        </span>

                                        <span>
                                            Recorded by Paws in Stride
                                        </span>

                                    </div>


                                </div>

                            `

                            : `

                                <div class="admin-walk-summary-empty">

                                    <strong>
                                        No recorded walk
                                    </strong>

                                    <span>
                                        A completed GPS-tracked walk will automatically appear here.
                                    </span>

                                </div>

                            `
                    }


                </div>

            `

            : "";


    mount.innerHTML =
        `

            <form
                class="admin-visit-report-form ${
                    walkingService
                        ? "admin-visit-report-form-walk"
                        : "admin-visit-report-form-nonwalk"
                }"
                data-visit-report-form
                data-visit-id="${visit.id}"
            >


                <div class="admin-visit-report-header">


                    <div>

                        <span class="admin-visit-report-eyebrow">
                            VISIT REPORT
                        </span>


                        <h5>
                            ${escapeHtml(
                                petNames
                            )}
                        </h5>


                        <p>
                            ${
                                walkingService
                                    ? "Add care updates, photos, notes, and your recorded walk summary."
                                    : "Add care updates, photos, and notes from this visit."
                            }
                        </p>

                    </div>


                    <button
                        type="button"
                        class="admin-visit-report-close"
                        data-visit-report-close
                        aria-label="Close visit report"
                    >
                        ×
                    </button>


                </div>


                <div class="admin-visit-report-content">


                    <div class="admin-visit-report-main">


                        <div class="admin-visit-report-section">


                            <span class="admin-visit-report-label">
                                Care Completed
                            </span>


                            <div class="admin-visit-care-grid">


                                <label class="admin-visit-care-option">

                                    <input
                                        type="checkbox"
                                        name="fed"
                                        ${
                                            report?.fed
                                                ? "checked"
                                                : ""
                                        }
                                    >

                                    <span>
                                        Fed
                                    </span>

                                </label>


                                <label class="admin-visit-care-option">

                                    <input
                                        type="checkbox"
                                        name="fresh_water"
                                        ${
                                            report?.fresh_water
                                                ? "checked"
                                                : ""
                                        }
                                    >

                                    <span>
                                        Fresh Water
                                    </span>

                                </label>


                                <label class="admin-visit-care-option">

                                    <input
                                        type="checkbox"
                                        name="pee"
                                        ${
                                            report?.pee
                                                ? "checked"
                                                : ""
                                        }
                                    >

                                    <span>
                                        Pee
                                    </span>

                                </label>


                                <label class="admin-visit-care-option">

                                    <input
                                        type="checkbox"
                                        name="poop"
                                        ${
                                            report?.poop
                                                ? "checked"
                                                : ""
                                        }
                                    >

                                    <span>
                                        Poop
                                    </span>

                                </label>


                            </div>


                        </div>


                        <div class="admin-visit-report-section">


                            <label
                                class="admin-visit-report-label"
                                for="visit-report-notes-${visit.id}"
                            >
                                Visit Notes
                            </label>


                            <textarea
                                id="visit-report-notes-${visit.id}"
                                name="notes"
                                class="admin-visit-report-notes"
                                placeholder="How did the visit go? Add anything the client should know..."
                            >${escapeHtml(
                                report?.notes ||
                                ""
                            )}</textarea>


                        </div>


                        ${
                            walkingService
                                ? photosSectionHtml
                                : ""
                        }


                    </div>


                    <div class="admin-visit-report-side">


                        ${
                            walkingService
                                ? walkSummarySectionHtml
                                : photosSectionHtml
                        }


                    </div>


                </div>


                <div class="admin-visit-report-footer">


                    <div
                        class="admin-visit-report-message"
                        data-visit-report-message
                    ></div>


                    <button
                        type="submit"
                        class="primary-button admin-save-visit-report-button"
                    >
                        ${
                            report
                                ? "Save Changes"
                                : "Save Visit Report"
                        }
                    </button>


                </div>


            </form>

        `;


    renderPendingVisitPhotos();

}

// ========================================
// DELETE SAVED VISIT REPORT MEDIA
// ========================================

// ========================================
// HOLD AND DRAG PHOTOS INTO A NEW ORDER (photo-cover.js)
// ========================================
// Saved report photos: the new order is saved right away (admin_reorder_visit_photos).
// Photos not uploaded yet, and boarding update drafts: the order is kept until saving/sending.
if (window.PisPhotoSort) {
    window.PisPhotoSort.register({
        items: "[data-saved-visit-media]",
        disabled: item => item.closest("form")?.dataset.savingReport === "true",
        onDrop: (item, from, to) => void reorderAdminVisitReportPhotos(item, from, to)
    });
    window.PisPhotoSort.register({
        items: ".admin-visit-pending-photo",
        disabled: item => item.closest("form")?.dataset.savingReport === "true",
        onDrop: (item, from, to) => {
            pendingVisitReportPhotos = window.PisPhotoSort.move(pendingVisitReportPhotos, from, to);
            renderPendingVisitPhotos();
        }
    });
    window.PisPhotoSort.register({
        items: "[data-boarding-photo-previews] .boarding-photo-preview",
        owns: item => Boolean(adminBoardingEditor) && item.closest("dialog") === adminBoardingEditor.dialog,
        disabled: () => !adminBoardingEditor || adminBoardingEditor.busy || adminBoardingEditor.draft.locked,
        onDrop: async (item, from, to) => {
            const state = adminBoardingEditor;
            collectAdminBoardingDraft(state);
            state.draft.photos = window.PisPhotoSort.move(state.draft.photos, from, to);
            renderAdminBoardingPhotoDrafts(state);
            try { await saveAdminBoardingDraft(state); }
            catch (error) { setAdminBoardingEditorMessage(state, error.message); }
        }
    });
}

async function reorderAdminVisitReportPhotos(item, from, to) {
    const grid = item.parentElement;
    const visitPhotos = activeVisitReportMedia.filter(media => media.photo_type === "visit");
    const others = activeVisitReportMedia.filter(media => media.photo_type !== "visit");
    const ordered = window.PisPhotoSort.move(visitPhotos, from, to);
    const putBack = () => {
        const tiles = [...grid.querySelectorAll("[data-saved-visit-media]")];
        const moved = tiles[to];
        if (moved) grid.insertBefore(moved, tiles[from + (from > to ? 1 : 0)] || null);
        refreshAdminVisitCoverPill(grid);
    };
    refreshAdminVisitCoverPill(grid);
    try {
        if (!navigator.onLine) throw new Error("You're offline. Reconnect and try again.");
        const visitId = ordered[0]?.visit_id ?? visitPhotos[0]?.visit_id;
        const { error } = await supabaseClient.rpc("admin_reorder_visit_photos", {
            p_visit_id: String(visitId),
            p_photo_ids: ordered.map(media => String(media.id))
        });
        if (error) {
            if (/admin_reorder_visit_photos/i.test(error.message || "") && /not find|does not exist|schema cache/i.test(error.message || "")) {
                throw new Error("Moving saved photos needs the new Supabase script (paws-photo-order.sql). Run it, then try again.");
            }
            throw error;
        }
        ordered.forEach((media, index) => { media.sort_order = index; });
        activeVisitReportMedia = [...ordered, ...others];
    } catch (error) {
        console.error("Photo order error:", error);
        putBack();
        (window.pisNotice || window.alert)(error?.message || "The new photo order couldn't be saved. Try again.");
    }
}

// The Cover button always sits on the first saved photo.
function refreshAdminVisitCoverPill(grid) {
    if (!grid || !window.PisCover) return;
    grid.querySelectorAll(".pis-cover-pill").forEach(pill => pill.remove());
    const first = grid.querySelector("[data-saved-visit-media]");
    const media = first && activeVisitReportMedia.find(item => String(item.id) === first.dataset.savedVisitMedia);
    if (media?.signed_url) first.insertAdjacentHTML("beforeend", window.PisCover.pillHtml(`data-adjust-visit-cover="${media.id}"`));
}

// Adjust how the report's first photo is framed on the client's Home card (photo-cover.js).
async function adjustAdminVisitReportCover(mediaId) {
    const item = activeVisitReportMedia.find(media => Number(media.id) === Number(mediaId));
    if (!item?.storage_path || !window.PisCover) return;
    try {
        const saved = await window.PisCover.load([item.storage_path]);
        const result = await window.PisCover.edit({ src: item.signed_url, box: saved.get(item.storage_path) });
        if (!result) return;
        await window.PisCover.save(item.storage_path, result.reset ? null : result.box);
        (window.pisNotice || window.alert)(result.reset ? "Cover reset to the standard framing." : "Cover saved ✓", "success");
    } catch (error) {
        console.error("Adjust cover error:", error);
        (window.pisNotice || window.alert)(error?.message || "The cover couldn't be saved. Try again.");
    }
}

async function deleteAdminVisitReportMedia(
    mediaId,
    button
) {


    const mediaItem =
        activeVisitReportMedia.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    mediaId
                )
        );


    if (
        !mediaItem
    ) {

        (window.pisNotice || window.alert)(
            "We couldn't find that photo."
        );

        return;

    }


    const mediaLabel =
        mediaItem.photo_type ===
        "route"

            ? "walk summary photo"

            : "visit photo";


    const confirmed =
        await confirmAdminChoice({
            title: "Delete this photo?",
            context: [
                mediaLabel.charAt(0).toUpperCase() + mediaLabel.slice(1),
                "It will be removed from the visit report."
            ],
            message: "This can't be undone.",
            confirmText: "Delete Photo",
            caution: true
        });


    if (
        !confirmed
    ) {

        return;

    }


    const originalButtonText =
        button?.textContent ||
        "×";


    if (
        button
    ) {

        button.disabled =
            true;


        button.textContent =
            "…";

    }


    try {


        // ========================================
        // DELETE DATABASE RECORD FIRST
        // ========================================

        const {
            error: databaseDeleteError
        } =
            await supabaseClient
                .from(
                    "visit_photos"
                )
                .delete()
                .eq(
                    "id",
                    mediaItem.id
                );


        if (
            databaseDeleteError
        ) {

            throw databaseDeleteError;

        }


        // ========================================
        // REMOVE FROM CURRENT ADMIN STATE
        // ========================================

        activeVisitReportMedia =
            activeVisitReportMedia.filter(
                item =>
                    Number(
                        item.id
                    ) !==
                    Number(
                        mediaItem.id
                    )
            );


        // ========================================
        // REMOVE PREVIEW IMMEDIATELY
        // ========================================

        const preview =
            button?.closest(
                "[data-saved-visit-media]"
            );


        if (
            preview
        ) {

            const grid = preview.parentElement;
            preview.remove();
            refreshAdminVisitCoverPill(grid);
            renderPendingVisitPhotos();

        }


        // ========================================
        // DELETE STORAGE FILE
        // ========================================

        if (
            mediaItem.storage_path
        ) {


            const {
                error: storageDeleteError
            } =
                await supabaseClient
                    .storage
                    .from(
                        VISIT_MEDIA_BUCKET
                    )
                    .remove([
                        mediaItem.storage_path
                    ]);


            if (
                storageDeleteError
            ) {


                console.warn(
                    "Visit media storage cleanup failed:",
                    storageDeleteError
                );

            }

        }


    } catch (
        error
    ) {


        console.error(
            "Delete visit report media error:",
            error
        );


        (window.pisNotice || window.alert)(
            "We couldn't delete that photo. Please try again."
        );


        if (
            button
        ) {

            button.disabled =
                false;


            button.textContent =
                originalButtonText;

        }

    }

}

// ========================================
// HANDLE VISIT PHOTOS
// ========================================

function handleVisitReportPhotos(
    input
) {


    const files =
        Array.from(
            input.files ||
            []
        );


    if (
        files.length ===
        0
    ) {

        return;

    }


    const validFiles =
        [];


    for (
        const file of files
    ) {


        if (
            !ALLOWED_PHOTO_TYPES.includes(
                file.type
            )
        ) {


            (window.pisNotice || window.alert)(
                "Visit photos must be JPG, PNG, or WebP images."
            );


            continue;

        }


        if (
            file.size >
            MAX_VISIT_MEDIA_SIZE
        ) {


            (window.pisNotice || window.alert)(
                "Each visit photo must be 10 MB or smaller."
            );


            continue;

        }


        validFiles.push(
            file
        );

    }


    pendingVisitReportPhotos.push(
        ...validFiles
    );


    input.value =
        "";


    renderPendingVisitPhotos();

}


// ========================================
// RENDER PENDING VISIT PHOTOS
// ========================================

function renderPendingVisitPhotos() {

    const container =
        document.querySelector(
            "[data-pending-visit-photos]"
        );

    // Free the previous previews before making new ones.
    for (const url of window.pendingVisitPhotoUrls || []) {
        URL.revokeObjectURL(url);
    }
    window.pendingVisitPhotoUrls = [];

    if (
        !container
    ) {
        return;
    }

    if (
        pendingVisitReportPhotos.length ===
        0
    ) {
        container.innerHTML =
            "";
        return;
    }

    // With no saved photos yet, the first new photo will be the cover on the client's
    // Home screen, so it gets the Cover button and can be framed before the report is saved.
    const coverIsNewPhoto =
        Boolean(window.PisCover) &&
        !activeVisitReportMedia.some(media => media.photo_type === "visit");

    // Thumbnails of the photos waiting to upload, like sit updates.
    container.innerHTML = `
        <div class="admin-visit-existing-media admin-visit-pending-thumbs">
            ${pendingVisitReportPhotos
                .map((file, index) => {
                    const url = URL.createObjectURL(file);
                    window.pendingVisitPhotoUrls.push(url);
                    return `
                        <div class="admin-visit-media-preview admin-visit-saved-media admin-visit-pending-photo">
                            <img src="${escapeHtml(url)}" alt="${escapeHtml(file.name || "Selected photo")}">
                            <button
                                type="button"
                                class="admin-visit-media-delete"
                                data-remove-pending-visit-photo="${index}"
                                aria-label="Remove photo"
                                title="Remove photo"
                            >
                                ×
                            </button>
                            ${index === 0 && coverIsNewPhoto ? window.PisCover.pillHtml("data-adjust-pending-visit-cover") : ""}
                        </div>
                    `;
                })
                .join("")}
        </div>
    `;

    container
        .querySelectorAll(
            "[data-remove-pending-visit-photo]"
        )
        .forEach(
            button => {
                button.addEventListener(
                    "click",
                    () => {
                        const index =
                            Number(
                                button.dataset
                                    .removePendingVisitPhoto
                            );

                        if (
                            Number.isNaN(
                                index
                            ) ||
                            button.closest("form")?.dataset.savingReport === "true"
                        ) {
                            return;
                        }

                        pendingVisitReportPhotos.splice(
                            index,
                            1
                        );

                        renderPendingVisitPhotos();
                    }
                );
            }
        );


    container
        .querySelector("[data-adjust-pending-visit-cover]")
        ?.addEventListener("click", async event => {
            const button = event.currentTarget;
            const file = pendingVisitReportPhotos[0];
            const img = button.closest(".admin-visit-pending-photo")?.querySelector("img");
            if (!file || !img || !window.PisCover || button.closest("form")?.dataset.savingReport === "true") return;
            const result = await window.PisCover.edit({ src: img.src, box: pendingVisitPhotoCovers.get(file) });
            if (!result) return;
            if (result.reset) pendingVisitPhotoCovers.delete(file);
            else pendingVisitPhotoCovers.set(file, result.box);
            (window.pisNotice || window.alert)(
                result.reset ? "Cover reset. It's saved with the report." : "Cover set ✓ It's saved with the report.",
                "success"
            );
        });
}


// ========================================
// AUTOMATIC WALK SUMMARY
// ========================================
//
// Walk statistics and route data now come
// directly from visit_walks and
// visit_walk_points.
//
// Manual Walk Summary photo uploads are
// no longer used.
// ========================================



// ========================================
// SAVE VISIT REPORT
// ========================================

async function saveAdminVisitReport(
    form
) {


    const visitId =
        Number(
            form.dataset.visitId
        );


    if (
        !visitId
    ) {

        return;

    }


    const saveButton =
        form.querySelector(
            ".admin-save-visit-report-button"
        );


    const message =
        form.querySelector(
            "[data-visit-report-message]"
        );


    saveButton.disabled =
        true;

    saveButton.textContent =
        "Saving...";

    message.textContent =
        "";

    form.dataset.savingReport =
        "true";

    form
        .querySelectorAll(
            "[data-remove-pending-visit-photo]"
        )
        .forEach(
            button => {
                button.disabled = true;
            }
        );


    try {


        // ========================================
        // COLLECT PER-PET CARE
        // ========================================

        const petCare =
            Array.from(
                form.querySelectorAll(
                    "[data-pet-care-card]"
                )
            )
                .map(
                    card => {


                        const petId =
                            Number(
                                card.dataset.petId
                            );


                        if (
                            !Number.isFinite(
                                petId
                            ) ||
                            petId <=
                            0
                        ) {

                            return null;

                        }


                        return {

                            pet_id:
                                petId,

                            fed:
                                Boolean(
                                    card.querySelector(
                                        '[data-pet-care-field="fed"]'
                                    )?.checked
                                ),

                            fresh_water:
                                Boolean(
                                    card.querySelector(
                                        '[data-pet-care-field="fresh_water"]'
                                    )?.checked
                                ),

                            pee:
                                Boolean(
                                    card.querySelector(
                                        '[data-pet-care-field="pee"]'
                                    )?.checked
                                ),

                            poop:
                                Boolean(
                                    card.querySelector(
                                        '[data-pet-care-field="poop"]'
                                    )?.checked
                                )

                        };

                    }
                )
                .filter(
                    Boolean
                );


        // ========================================
        // LEGACY AGGREGATE CARE
        // TEMPORARY CLIENT COMPATIBILITY
        // ========================================

        const aggregateFed =
            petCare.some(
                item =>
                    item.fed
            );


        const aggregateFreshWater =
            petCare.some(
                item =>
                    item.fresh_water
            );


        const aggregatePee =
            petCare.some(
                item =>
                    item.pee
            );


        const aggregatePoop =
            petCare.some(
                item =>
                    item.poop
            );


        // ========================================
        // SAVE OVERALL VISIT REPORT
        // ========================================

        const payload = {

            visit_id:
                visitId,

            created_by:
                currentUser.id,

            notes:
                String(
                    form.elements.notes?.value ||
                    ""
                )
                    .trim() ||
                null,

            fed:
                aggregateFed,

            fresh_water:
                aggregateFreshWater,

            pee:
                aggregatePee,

            poop:
                aggregatePoop,

            updated_at:
                new Date()
                    .toISOString()

        };


        const {
            data: savedReport,
            error: reportError
        } =
            await supabaseClient
                .from(
                    "visit_reports"
                )
                .upsert(
                    payload,
                    {
                        onConflict:
                            "visit_id"
                    }
                )
                .select("*")
                .single();


        if (
            reportError
        ) {

            throw reportError;

        }


        // ========================================
        // SAVE PER-PET CARE
        // ========================================

        if (
            petCare.length >
            0
        ) {


            const petCareRows =
                petCare.map(
                    item => ({

                        visit_report_id:
                            savedReport.id,

                        pet_id:
                            item.pet_id,

                        fed:
                            item.fed,

                        fresh_water:
                            item.fresh_water,

                        pee:
                            item.pee,

                        poop:
                            item.poop

                    })
                );


            const {
                error: petCareError
            } =
                await supabaseClient
                    .from(
                        "visit_report_pet_care"
                    )
                    .upsert(
                        petCareRows,
                        {
                            onConflict:
                                "visit_report_id,pet_id"
                        }
                    );


            if (
                petCareError
            ) {

                throw petCareError;

            }

        }


        // ========================================
        // UPLOAD NORMAL VISIT PHOTOS
        // ========================================

        // Progress shows on the button. Each photo leaves the list once it's
        // uploaded, so trying again after an error never uploads it twice.
        const photoCount =
            pendingVisitReportPhotos.length;

        let uploadedCount =
            0;

        while (
            pendingVisitReportPhotos.length >
            0
        ) {

            saveButton.textContent =
                `Uploading Photo ${uploadedCount + 1} of ${Math.max(photoCount, uploadedCount + pendingVisitReportPhotos.length)}…`;

            await uploadVisitReportMedia(
                visitId,
                pendingVisitReportPhotos[0],
                "visit",
                uploadedCount
            );

            pendingVisitReportPhotos.shift();

            uploadedCount++;

        }

        saveButton.textContent =
            "Saving...";

        // ========================================
        // PUBLISH VISIT REPORT
        // ========================================
        //
        // Only the first successful publish changes
        // published_at from NULL to a timestamp.
        //
        // The database condition below prevents
        // duplicate report notifications on edits.
        // ========================================
        
        const {
            data:
                publishedReport,
        
            error:
                publishError
        } =
            await supabaseClient
                .from(
                    "visit_reports"
                )
                .update({
                    published_at:
                        new Date()
                            .toISOString()
                })
                .eq(
                    "id",
                    savedReport.id
                )
                .is(
                    "published_at",
                    null
                )
                .select("*")
                .maybeSingle();
        
        
        if (
            publishError
        ) {
        
            throw publishError;
        
        }
        
        
        if (
            publishedReport
        ) {
        
            Object.assign(
                savedReport,
                publishedReport
            );
        
        }
        
        // ========================================
        // UPDATE LOCAL VISIT REPORT STATE
        // ========================================

        const existingIndex =
            allVisitReports.findIndex(
                report =>
                    Number(
                        report.visit_id
                    ) ===
                    Number(
                        visitId
                    )
            );


        if (
            existingIndex >=
            0
        ) {


            allVisitReports[
                existingIndex
            ] =
                savedReport;

        } else {


            allVisitReports.push(
                savedReport
            );

        }


        pendingVisitReportPhotos =
            [];


        message.textContent =
            "Visit report saved ✓";


        saveButton.textContent =
            "Saved ✓";


        setTimeout(
            () => {


                closeAdminVisitReport();


                renderAdminDayServices();

            },
            700
        );


    } catch (
        error
    ) {


        console.error(
            "Visit report save error:",
            error
        );


        message.textContent =
            "We couldn't save this visit report.";

        saveButton.disabled =
            false;

        saveButton.textContent =
            "Save Visit Report";

        delete form.dataset.savingReport;

        // Show only the photos that still need uploading.
        renderPendingVisitPhotos();

    }

}


// ========================================
// UPLOAD NORMAL VISIT PHOTO
// ========================================

async function uploadVisitReportMedia(
    visitId,
    file,
    photoType,
    sortOrder
) {


    const extension =
        getFileExtensionForMime(
            file.type
        );


    const storagePath =
        `${visitId}/${photoType}-${crypto.randomUUID()}.${extension}`;


    const {
        error: uploadError
    } =
        await supabaseClient
            .storage
            .from(
                VISIT_MEDIA_BUCKET
            )
            .upload(
                storagePath,
                file,
                {
                    contentType:
                        file.type,

                    cacheControl:
                        "3600",

                    upsert:
                        false
                }
            );


    if (
        uploadError
    ) {

        throw uploadError;

    }


    const {
        error: databaseError
    } =
        await supabaseClient
            .from("visit_photos")
            .insert({

                visit_id:
                    visitId,

                storage_path:
                    storagePath,

                photo_type:
                    photoType,

                sort_order:
                    sortOrder

            });


    if (
        databaseError
    ) {


        await supabaseClient
            .storage
            .from(
                VISIT_MEDIA_BUCKET
            )
            .remove([
                storagePath
            ]);


        throw databaseError;

    }

}

// ========================================
// VISIT DURATION
// ========================================

function getVisitDurationMinutes(
    visit
) {


    if (
        !visit.checked_in_at ||
        !visit.completed_at
    ) {


        return null;

    }



    const start =
        new Date(
            visit.checked_in_at
        );


    const end =
        new Date(
            visit.completed_at
        );



    const difference =
        end.getTime() -
        start.getTime();



    if (
        !Number.isFinite(
            difference
        ) ||
        difference <
        0
    ) {


        return null;

    }



    return Math.max(

        0,

        Math.round(

            difference /
            60000

        )

    );

}



// ========================================
// FORMAT VISIT TIME
// ========================================

function formatVisitTimestamp(
    timestamp
) {


    if (!timestamp) {


        return "";

    }



    const date =
        new Date(
            timestamp
        );



    if (
        Number.isNaN(
            date.getTime()
        )
    ) {


        return "";

    }



    return date.toLocaleTimeString(

        "en-US",

        {

            hour:
                "numeric",

            minute:
                "2-digit"

        }

    );

}



// ========================================
// PETS FOR VISIT
// ========================================

function getAdminPetsForVisit(
    visit
) {


    const relations =
        allVisitPets
            .filter(

                relation =>

                    Number(
                        relation.visit_id
                    ) ===

                    Number(
                        visit.id
                    )

            )
            .sort(

                (a, b) =>

                    Number(
                        b.is_primary
                    ) -

                    Number(
                        a.is_primary
                    )

            );



    const pets =
        relations
            .map(

                relation =>

                    allPets.find(

                        pet =>

                            Number(
                                pet.id
                            ) ===

                            Number(
                                relation.pet_id
                            )

                    )

            )
            .filter(Boolean);



    // Legacy fallback

    if (
        pets.length ===
        0 &&
        visit.pet_id
    ) {


        const legacyPet =
            allPets.find(

                pet =>

                    Number(
                        pet.id
                    ) ===

                    Number(
                        visit.pet_id
                    )

            );



        if (
            legacyPet
        ) {


            return [
                legacyPet
            ];

        }

    }



    return pets;

}



// ========================================
// SERVICE SORTING
// ========================================

function compareAdminVisits(
    a,
    b
) {


    const timeA =
        getTimeWindowSortMinutes(
            a.time_window
        );


    const timeB =
        getTimeWindowSortMinutes(
            b.time_window
        );



    if (
        timeA !==
        timeB
    ) {


        return (
            timeA -
            timeB
        );

    }



    return (
        Number(
            a.id
        ) -
        Number(
            b.id
        )
    );

}



// ========================================
// TIME WINDOW SORT
// ========================================

function getTimeWindowSortMinutes(
    timeWindow
) {


    if (
        !timeWindow
    ) {


        return 99999;

    }



    const firstPart =
        String(
            timeWindow
        )
            .split("-")[0]
            .trim();



    const match =
        firstPart.match(

            /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i

        );



    if (
        !match
    ) {


        return 99999;

    }



    let hour =
        Number(
            match[1]
        );


    const minute =
        Number(
            match[2] ||
            0
        );


    const period =
        match[3]
            .toUpperCase();



    if (
        hour ===
        12
    ) {


        hour =
            0;

    }



    if (
        period ===
        "PM"
    ) {


        hour +=
            12;

    }



    return (
        hour *
        60 +
        minute
    );

}



// ========================================
// HELPERS
// ========================================

function valueOrNull(
    id
) {


    const element =
        document.getElementById(
            id
        );



    if (
        !element
    ) {


        return null;

    }



    const value =
        String(
            element.value ??
            ""
        )
            .trim();



    return (
        value ||
        null
    );

}



function getInitials(
    name
) {


    const words =
        String(
            name ||
            ""
        )
            .trim()
            .split(/\s+/)
            .filter(Boolean);



    if (
        words.length ===
        0
    ) {


        return "?";

    }



    if (
        words.length ===
        1
    ) {


        return words[0]
            .slice(
                0,
                2
            )
            .toUpperCase();

    }



    return (

        words[0][0] +

        words[
            words.length - 1
        ][0]

    )
        .toUpperCase();

}



function getFileExtensionForMime(
    mime
) {


    switch (
        mime
    ) {


        case "image/jpeg":

            return "jpg";


        case "image/png":

            return "png";


        case "image/webp":

            return "webp";


        default:

            throw new Error(
                "Unsupported file type."
            );

    }

}



function parseLocalDate(
    dateString
) {


    const [

        year,
        month,
        day

    ] =
        String(
            dateString
        )
            .split("-")
            .map(Number);



    return new Date(

        year,
        month - 1,
        day

    );

}



function makeDateString(
    year,
    month,
    day
) {


    return `${year}-${String(

        month + 1

    ).padStart(

        2,
        "0"

    )}-${String(

        day

    ).padStart(

        2,
        "0"

    )}`;

}



function getLocalDateString() {


    const date =
        new Date();



    return makeDateString(

        date.getFullYear(),
        date.getMonth(),
        date.getDate()

    );

}



function formatLongDate(
    dateString
) {


    return parseLocalDate(
        dateString
    )
        .toLocaleDateString(

            "en-US",

            {

                weekday:
                    "long",

                month:
                    "long",

                day:
                    "numeric",

                year:
                    "numeric"

            }

        );

}



function formatStatus(
    status
) {


    if (
        !status
    ) {


        return "Not Set";

    }



    return String(
        status
    )
        .replaceAll(
            "_",
            " "
        )
        .replace(

            /\b\w/g,

            character =>
                character.toUpperCase()

        );

}



function escapeHtml(
    value
) {


    return String(
        value ??
        ""
    )
        .replaceAll(
            "&",
            "&amp;"
        )
        .replaceAll(
            "<",
            "&lt;"
        )
        .replaceAll(
            ">",
            "&gt;"
        )
        .replaceAll(
            '"',
            "&quot;"
        )
        .replaceAll(
            "'",
            "&#039;"
        );

}



function clearAdminPhotoPreviewUrl() {


    if (
        adminPhotoPreviewObjectUrl
    ) {


        URL.revokeObjectURL(
            adminPhotoPreviewObjectUrl
        );


        adminPhotoPreviewObjectUrl =
            null;

    }

}

// ========================================
// ADMIN PWA SERVICE WORKER
// ========================================

async function registerAdminServiceWorker() {
    if (window.Capacitor?.isNativePlatform()) return;

    if (
        !(
            "serviceWorker" in navigator
        )
    ) {

        return;

    }


    try {

        const registration =
            await navigator
                .serviceWorker
                .register(
                    "/portal/service-worker.js",
                    {
                        scope:
                            "/portal/",

                        updateViaCache:
                            "none"
                    }
                );


        await registration
            .update();


        console.log(
            "Admin service worker registered:",
            registration.scope
        );

    }
    catch (
        error
    ) {

        console.error(
            "Admin service worker registration failed:",
            error
        );

    }

}


window.addEventListener(
    "load",
    () => {

        registerAdminServiceWorker();

    }
);


// ========================================
// ADMIN PUSH NOTIFICATIONS
// ========================================

const ADMIN_VAPID_PUBLIC_KEY =
    "BJMZyLb__6L55n-7l1SB3H97mQDGkUXiudH4X9EQMjqO2Do7jIGtS9Gu-gxkIZ5sMxrfLsCo5EaWpGb6kRi5_DA";


const adminPushNotificationsButton =
    document.getElementById(
        "admin-enable-push-notifications"
    );


const adminPushNotificationStatus =
    document.getElementById(
        "admin-push-notification-status"
    );


const adminPushNotificationAction =
    document.getElementById(
        "admin-push-notification-action"
    );


const adminPushNotificationsModal =
    document.getElementById(
        "admin-push-notifications-modal"
    );


const adminPushNotificationsClose =
    document.getElementById(
        "admin-push-notifications-close"
    );


const adminPushModalEnableButton =
    document.getElementById(
        "admin-push-modal-enable-button"
    );


const adminPushModalStatus =
    document.getElementById(
        "admin-push-modal-status"
    );


// ========================================
// ADMIN PUSH PREFERENCE KEYS
// ========================================

const ADMIN_PUSH_PREFERENCE_KEYS = [
    "new_bookings",
    "new_clients",
    "messages",
    "cancellations",
    "schedule_changes",
    "visit_activity"
];


// ========================================
// OPEN ADMIN PUSH SETTINGS
// ========================================

async function openAdminPushNotificationsModal() {

    if (
        !adminPushNotificationsModal
    ) {

        return;

    }


    adminPushNotificationsModal.hidden =
        false;


    document.body.classList.add(
        "admin-modal-open"
    );


    await Promise.all([
        updateAdminPushNotificationUI(),
        loadAdminPushPreferences()
    ]);

}


// ========================================
// CLOSE ADMIN PUSH SETTINGS
// ========================================

function closeAdminPushNotificationsModal() {

    if (
        !adminPushNotificationsModal
    ) {

        return;

    }


    adminPushNotificationsModal.hidden =
        true;


    document.body.classList.remove(
        "admin-modal-open"
    );

}


// ========================================
// LOAD ADMIN PUSH PREFERENCES
// ========================================

async function loadAdminPushPreferences(background = false) {

    if (
        !currentUser?.id
    ) {

        return;

    }


    try {

        const {
            data:
                preferences,

            error
        } =
            await supabaseClient
                .from(
                    "admin_notification_preferences"
                )
                .select(
                    `
                        new_bookings,
                        new_clients,
                        messages,
                        cancellations,
                        schedule_changes,
                        visit_activity
                    `
                )
                .eq(
                    "user_id",
                    currentUser.id
                )
                .maybeSingle();


        if (
            error
        ) {

            throw error;

        }


        if (
            !preferences
        ) {

            console.warn(
                "No admin notification preferences were found."
            );

            return;

        }


        if (background && window.PawsLiveSync?.deferForms('#admin-push-notifications-modal', 'admin_notification_preferences')) return;

        ADMIN_PUSH_PREFERENCE_KEYS.forEach(
            preferenceKey => {

                const input =
                    document.querySelector(
                        `[data-admin-push-preference="${preferenceKey}"]`
                    );


                if (
                    !input
                ) {

                    return;

                }


                input.checked =
                    preferences[
                        preferenceKey
                    ] !==
                    false;

            }
        );

    }
    catch (error) {

        console.error(
            "Admin push preference load error:",
            error
        );

    }

}

// ========================================
// SAVE ADMIN PUSH PREFERENCE
// ========================================

async function saveAdminPushPreference(
    preferenceKey,
    enabled
) {

    if (
        !currentUser?.id ||
        !ADMIN_PUSH_PREFERENCE_KEYS.includes(
            preferenceKey
        )
    ) {

        return false;

    }


    const {
        error
    } =
        await supabaseClient
            .from(
                "admin_notification_preferences"
            )
            .update({
                [preferenceKey]:
                    enabled,

                updated_at:
                    new Date()
                        .toISOString()
            })
            .eq(
                "user_id",
                currentUser.id
            );


    if (
        error
    ) {

        console.error(
            "Admin push preference save error:",
            error
        );


        return false;

    }


    console.log(
        "Admin push preference saved:",
        preferenceKey,
        enabled
    );


    return true;

}

// ========================================
// UPDATE ADMIN PUSH UI
// ========================================

async function updateAdminPushNotificationUI() {

    // ========================================
    // ANDROID APP (NATIVE PUSH)
    // ========================================

    if (
        window.Capacitor?.isNativePlatform?.() &&
        window.Capacitor.Plugins?.PushNotifications
    ) {

        const nativePermission =
            await window.Capacitor.Plugins.PushNotifications
                .checkPermissions()
                .catch(() => ({ receive: "denied" }));

        const nativeEnabled =
            nativePermission.receive === "granted";

        const phoneSettings =
            window.Capacitor.getPlatform?.() === "ios"
                ? "iPhone Settings"
                : "Android Settings";

        const nativeText =
            nativeEnabled
                ? "Notifications are enabled in this app."
                : `Notifications are turned off for this app in ${phoneSettings}.`;

        if (adminPushNotificationStatus) {
            adminPushNotificationStatus.textContent = nativeText;
        }

        if (adminPushNotificationAction) {
            adminPushNotificationAction.textContent = nativeEnabled ? "\u2713" : "!";
        }

        if (adminPushModalStatus) {
            adminPushModalStatus.textContent = nativeText;
        }

        if (adminPushModalEnableButton) {
            adminPushModalEnableButton.disabled = true;
            adminPushModalEnableButton.textContent =
                nativeEnabled
                    ? "Notifications Enabled"
                    : `Turn On in ${phoneSettings}`;
        }

        return;

    }


    const pushSupported =
        (
            "serviceWorker" in navigator &&
            "PushManager" in window &&
            "Notification" in window
        );


    // ========================================
    // UNSUPPORTED
    // ========================================

    if (!pushSupported) {

        if (adminPushNotificationStatus) {
            adminPushNotificationStatus.textContent =
                "Push notifications are not supported on this device.";
        }

        if (adminPushNotificationAction) {
            adminPushNotificationAction.textContent = "\u2014";
        }

        if (adminPushModalStatus) {
            adminPushModalStatus.textContent =
                "Push notifications are not supported on this device.";
        }

        if (adminPushModalEnableButton) {
            adminPushModalEnableButton.disabled = true;
            adminPushModalEnableButton.textContent = "Not Supported";
        }

        return;

    }


    // ========================================
    // BLOCKED
    // ========================================

    if (Notification.permission === "denied") {

        if (adminPushNotificationStatus) {
            adminPushNotificationStatus.textContent =
                "Notifications are blocked on this device.";
        }

        if (adminPushNotificationAction) {
            adminPushNotificationAction.textContent = "!";
        }

        if (adminPushModalStatus) {
            adminPushModalStatus.textContent =
                "Notifications are blocked in your browser or device settings.";
        }

        if (adminPushModalEnableButton) {
            adminPushModalEnableButton.disabled = true;
            adminPushModalEnableButton.textContent = "Blocked";
        }

        return;

    }


    // ========================================
    // NOT ENABLED YET
    // ========================================

    if (Notification.permission !== "granted") {

        if (adminPushNotificationStatus) {
            adminPushNotificationStatus.textContent =
                "Configure notification alerts for this device.";
        }

        if (adminPushNotificationAction) {
            adminPushNotificationAction.textContent = "\u2192";
        }

        if (adminPushModalStatus) {
            adminPushModalStatus.textContent =
                "Notifications have not been enabled on this device yet.";
        }

        if (adminPushModalEnableButton) {
            adminPushModalEnableButton.disabled = false;
            adminPushModalEnableButton.textContent = "Enable Notifications";
        }

        return;

    }


    // ========================================
    // CHECK EXISTING SUBSCRIPTION
    // ========================================

    try {

        const registration =
            await navigator.serviceWorker.ready;

        const subscription =
            await registration.pushManager.getSubscription();

        if (subscription) {

            if (adminPushNotificationStatus) {
                adminPushNotificationStatus.textContent =
                    "Notifications are enabled on this device.";
            }

            if (adminPushNotificationAction) {
                adminPushNotificationAction.textContent = "\u2713";
            }

            if (adminPushModalStatus) {
                adminPushModalStatus.textContent =
                    "Notifications are enabled on this device.";
            }

            if (adminPushModalEnableButton) {
                adminPushModalEnableButton.disabled = true;
                adminPushModalEnableButton.textContent = "Notifications Enabled";
            }

            return;

        }

    }
    catch (error) {

        console.error(
            "Admin push status check error:",
            error
        );

    }


    // ========================================
    // PERMISSION GRANTED BUT NO SUBSCRIPTION
    // ========================================

    if (adminPushNotificationStatus) {
        adminPushNotificationStatus.textContent =
            "This device still needs to be registered for notifications.";
    }

    if (adminPushNotificationAction) {
        adminPushNotificationAction.textContent = "\u2192";
    }

    if (adminPushModalStatus) {
        adminPushModalStatus.textContent =
            "Notification permission is enabled, but this device still needs to be registered.";
    }

    if (adminPushModalEnableButton) {
        adminPushModalEnableButton.disabled = false;
        adminPushModalEnableButton.textContent = "Register Device";
    }

}

// ========================================
// CONVERT BASE64URL TO UINT8ARRAY
// ========================================

function adminUrlBase64ToUint8Array(
    base64String
) {

    const padding =
        "=".repeat(
            (
                4 -
                (
                    base64String.length %
                    4
                )
            ) %
            4
        );


    const base64 =
        (
            base64String +
            padding
        )
            .replace(
                /-/g,
                "+"
            )
            .replace(
                /_/g,
                "/"
            );


    const rawData =
        window.atob(
            base64
        );


    return Uint8Array.from(
        [...rawData]
            .map(
                character =>
                    character.charCodeAt(0)
            )
    );

}


// ========================================
// SAVE ADMIN PUSH SUBSCRIPTION
// ========================================

async function saveAdminPushSubscription(
    subscription
) {

    if (
        !currentUser?.id
    ) {

        throw new Error(
            "No authenticated admin user is available for push registration."
        );

    }


    const subscriptionJson =
        subscription.toJSON();


    const p256dh =
        subscriptionJson
            ?.keys
            ?.p256dh;


    const auth =
        subscriptionJson
            ?.keys
            ?.auth;


    if (
        !subscription.endpoint ||
        !p256dh ||
        !auth
    ) {

        throw new Error(
            "Admin push subscription information is incomplete."
        );

    }


    const {
        data:
            subscriptionId,

        error
    } =
        await supabaseClient
            .rpc(
                "claim_push_subscription",
                {
                    p_endpoint:
                        subscription.endpoint,

                    p_p256dh:
                        p256dh,

                    p_auth:
                        auth,

                    p_user_agent:
                        navigator.userAgent
                }
            );


    if (
        error
    ) {

        throw error;

    }


    console.log(
        "Admin push subscription claimed:",
        subscriptionId
    );


    return subscriptionId;

}


// ========================================
// ENSURE ADMIN PUSH SUBSCRIPTION
// ========================================

async function ensureAdminPushSubscription() {

    if (
        !(
            "serviceWorker" in navigator
        ) ||
        !(
            "PushManager" in window
        ) ||
        !(
            "Notification" in window
        )
    ) {

        return null;

    }


    if (
        Notification.permission !==
        "granted"
    ) {

        return null;

    }


    const registration =
        await navigator
            .serviceWorker
            .ready;


    let subscription =
        await registration
            .pushManager
            .getSubscription();


    if (
        !subscription
    ) {

        subscription =
            await registration
                .pushManager
                .subscribe(
                    {
                        userVisibleOnly:
                            true,

                        applicationServerKey:
                            adminUrlBase64ToUint8Array(
                                ADMIN_VAPID_PUBLIC_KEY
                            )
                    }
                );

    }


    await saveAdminPushSubscription(
        subscription
    );


    return subscription;

}


// ========================================
// ENABLE ADMIN PUSH NOTIFICATIONS
// ========================================

async function enableAdminPushNotifications() {

    if (
        !adminPushModalEnableButton
    ) {

        return;

    }


    adminPushModalEnableButton.disabled =
        true;


    adminPushModalEnableButton.textContent =
        "Setting Up...";


    if (
        adminPushModalStatus
    ) {

        adminPushModalStatus.textContent =
            "Setting up notifications on this device...";

    }


    try {

        if (
            !(
                "serviceWorker" in navigator
            ) ||
            !(
                "PushManager" in window
            ) ||
            !(
                "Notification" in window
            )
        ) {

            throw new Error(
                "Push notifications are not supported on this device."
            );

        }


        let permission =
            Notification.permission;


        if (
            permission ===
            "default"
        ) {

            permission =
                await Notification
                    .requestPermission();

        }


        if (
            permission !==
            "granted"
        ) {

            await updateAdminPushNotificationUI();

            return;

        }


        const subscription =
            await ensureAdminPushSubscription();


        if (
            !subscription
        ) {

            throw new Error(
                "Unable to create a push subscription for this device."
            );

        }


        console.log(
            "Admin push notifications enabled:",
            subscription.endpoint
        );


        await updateAdminPushNotificationUI();

    }
    catch (error) {

        console.error(
            "Admin push notification setup error:",
            error
        );


        if (
            adminPushModalStatus
        ) {

            adminPushModalStatus.textContent =
                "We couldn't finish setting up notifications on this device.";

        }


        adminPushModalEnableButton.disabled =
            false;

        adminPushModalEnableButton.textContent =
            "Try Again";

    }

}


// ========================================
// ADMIN PUSH PREFERENCE EVENTS
// ========================================

document
    .querySelectorAll(
        "[data-admin-push-preference]"
    )
    .forEach(
        input => {

            input.addEventListener(
                "change",
                async event => {

                    const preferenceKey =
                        event.target
                            .dataset
                            .adminPushPreference;


                    const enabled =
                        event.target
                            .checked;


                    event.target.disabled =
                        true;


                    const saved =
                        await saveAdminPushPreference(
                            preferenceKey,
                            enabled
                        );


                    if (
                        !saved
                    ) {

                        event.target.checked =
                            !enabled;

                    }


                    event.target.disabled =
                        false;

                }
            );

        }
    );


// ========================================
// ADMIN PUSH MODAL EVENTS
// ========================================

adminPushNotificationsButton
    ?.addEventListener(
        "click",
        openAdminPushNotificationsModal
    );


adminPushModalEnableButton
    ?.addEventListener(
        "click",
        enableAdminPushNotifications
    );


adminPushNotificationsClose
    ?.addEventListener(
        "click",
        closeAdminPushNotificationsModal
    );


document
    .querySelector(
        "[data-close-admin-push-notifications]"
    )
    ?.addEventListener(
        "click",
        closeAdminPushNotificationsModal
    );


document.addEventListener(
    "keydown",
    event => {

        if (
            event.key ===
                "Escape" &&
            adminPushNotificationsModal &&
            !adminPushNotificationsModal.hidden
        ) {

            closeAdminPushNotificationsModal();

        }

    }
);


updateAdminPushNotificationUI();

// ========================================
// LOGOUT
// ========================================

let adminLogoutRunning =
    false;

// ========================================
// GENERAL CONFIRMATION
// ========================================
// The same popup as Start Visit / Finish Visit, for anything else that
// needs a yes or no (like logging out).
// ========================================

function confirmAdminChoice({
    title,
    context = "",
    message,
    confirmText,
    cancelText = "Cancel",
    caution = false
}) {

    const dialog =
        document.getElementById("admin-visit-action-confirm");
    const titleEl =
        document.getElementById("admin-visit-confirm-title");
    const contextEl =
        document.getElementById("admin-visit-confirm-context");
    const messageEl =
        document.getElementById("admin-visit-confirm-message");
    const cancelButton =
        document.getElementById("admin-visit-confirm-cancel");
    const confirmButton =
        document.getElementById("admin-visit-confirm-accept");

    if (
        !dialog ||
        !titleEl ||
        !contextEl ||
        !messageEl ||
        !cancelButton ||
        !confirmButton ||
        typeof dialog.showModal !== "function"
    ) {
        return Promise.resolve(
            window.confirm(`${title}\n\n${message}`)
        );
    }

    if (dialog.open) {
        return Promise.resolve(false);
    }

    titleEl.textContent = title;
    const contextLines =
        (Array.isArray(context) ? context : [context]).filter(Boolean);

    setAdminConfirmContext(
        contextEl,
        contextLines.map((text, index) => ({ kind: index === 0 ? "main" : "who", text }))
    );
    // a question, not a problem: keep its words plain even when they say "can't"
    messageEl.dataset.pisToneFixed = "info";
    messageEl.textContent = message;
    confirmButton.textContent = confirmText;
    cancelButton.textContent = cancelText;
    dialog.dataset.caution = String(Boolean(caution));
    delete dialog.dataset.kind;
    dialog.returnValue = "";

    return new Promise(resolve => {

        function cleanup() {
            cancelButton.removeEventListener("click", cancel);
            confirmButton.removeEventListener("click", confirm);
            dialog.removeEventListener("cancel", handleEscape);
            dialog.removeEventListener("close", handleClose);
            // Visit popups always show their details box.
            contextEl.style.display = "";
            cancelButton.textContent = "Cancel";
            delete messageEl.dataset.pisToneFixed;
        }

        function cancel() {
            dialog.close("cancelled");
        }

        function confirm() {
            dialog.close("confirmed");
        }

        function handleEscape(event) {
            event.preventDefault();
            cancel();
        }

        function handleClose() {
            const confirmed =
                dialog.returnValue === "confirmed";
            cleanup();
            resolve(confirmed);
        }

        cancelButton.addEventListener("click", cancel);
        confirmButton.addEventListener("click", confirm);
        dialog.addEventListener("cancel", handleEscape);
        dialog.addEventListener("close", handleClose);

        try {
            dialog.showModal();
            // Enter initially activates Cancel, not Confirm.
            cancelButton.focus({ preventScroll: true });
        } catch (error) {
            cleanup();
            resolve(window.confirm(`${title}\n\n${message}`));
        }

    });

}
// ========================================

document.getElementById(
    "admin-logout-button"
)?.addEventListener(

    "click",

    async () => {

        if (adminLogoutRunning) {
            return;
        }

        if (window.PawsNative) {
            try { await window.PawsNative.canLogout(); }
            catch (error) { (window.pisNotice || window.alert)(error.message); return; }
        }

        // Ask first, in the same popup as Start Visit / Finish Visit.
        adminLogoutRunning = true;

        const name =
            currentProfile?.full_name ||
            "";

        const email =
            currentProfile?.email ||
            currentUser?.email ||
            "";

        const confirmed =
            await confirmAdminChoice({
                title:
                    "Log out?",
                context:
                    [
                        name ? `Signed in as ${name}` : email ? "Signed in" : "",
                        email && email !== name ? email : ""
                    ],
                message:
                    window.PisNativePush
                        ? "You’ll need to sign in again to see your schedule. Visit alerts stop on this phone until you sign back in."
                        : "You’ll need to sign in again to see your schedule.",
                confirmText:
                    "Log Out",
                caution:
                    true
            });

        if (!confirmed) {
            adminLogoutRunning = false;
            return;
        }

        const logoutButton =
            document.getElementById("admin-logout-button");

        if (logoutButton) {
            logoutButton.disabled = true;
            logoutButton.textContent = "Logging Out…";
        }

        // Android app: stop sending this account's alerts to this phone.
        if (window.PisNativePush) {
            await window.PisNativePush.release();
        }
        await supabaseClient
            .auth
            .signOut();



        window.location.href =
            "./login.html";

    }

);


// ========================================
// ADMIN MESSAGING
// ========================================

let adminConversations =
    [];

let adminConversationMessages =
    [];

let activeAdminConversationId =
    null;

let adminMessageChannel =
    null;

let adminMessagingInitialized =
    false;


// ========================================
// INITIALIZE ADMIN MESSAGING
// ========================================

async function initializeAdminMessaging() {

    if (
        adminMessagingInitialized ||
        !currentUser
    ) {
        return;
    }


    adminMessagingInitialized =
        true;


    setupAdminMessageEvents();


    try {

        await loadAdminConversations();

        subscribeToAdminMessages();

    } catch (error) {

        console.error(
            "Admin messaging initialization error:",
            error
        );


        showAdminMessageError(
            "Messages are temporarily unavailable."
        );

    }

}


// ========================================
// LOAD ADMIN CONVERSATIONS
// ========================================

async function loadAdminConversations() {

    const {
        data: conversations,
        error: conversationError
    } =
        await supabaseClient
            .from("conversations")
            .select("*")
            .order(
                "last_message_at",
                {
                    ascending: false,
                    nullsFirst: false
                }
            );


    if (conversationError) {

        throw conversationError;

    }


    const conversationData =
        conversations ||
        [];


    if (
        conversationData.length ===
        0
    ) {

        adminConversations =
            [];

        renderAdminConversationList();

        updateAdminMessageUnreadBadge();

        return;

    }


    const clientIds =
        [
            ...new Set(
                conversationData
                    .map(
                        conversation =>
                            conversation.client_id
                    )
                    .filter(Boolean)
            )
        ];


    const conversationIds =
        conversationData.map(
            conversation =>
                conversation.id
        );


    const [
        profilesResult,
        messagesResult
    ] =
        await Promise.all([

            supabaseClient
                .from("profiles")
                .select(
                    "id, full_name, email, phone"
                )
                .in(
                    "id",
                    clientIds
                ),

            supabaseClient
                .from("messages")
                .select(
                    `
                    id,
                    conversation_id,
sender_id,
                    sender_name,
                    body,
                    read_at,
                    created_at
                    `
                )
                .in(
                    "conversation_id",
                    conversationIds
                )
                .order(
                    "created_at",
                    {
                        ascending: false
                    }
                )

        ]);


    if (profilesResult.error) {

        throw profilesResult.error;

    }


    if (messagesResult.error) {

        throw messagesResult.error;

    }


    const profiles =
        profilesResult.data ||
        [];


    const messages =
        messagesResult.data ||
        [];


    adminConversations =
        conversationData
            .map(
                conversation => {

                    const client =
                        profiles.find(
                            profile =>
                                profile.id ===
                                conversation.client_id
                        ) ||
                        null;


                    const conversationMessages =
                        messages.filter(
                            message =>
                                Number(
                                    message.conversation_id
                                ) ===
                                Number(
                                    conversation.id
                                )
                        );


                    const latestMessage =
                        conversationMessages[0] ||
                        null;


                    const unreadCount =
                        conversationMessages.filter(
                            message =>
                                message.sender_id ===
                                    conversation.client_id &&
                                !message.read_at
                        )
                        .length;


                    return {

                        ...conversation,

                        client,

                        latestMessage,

                        unreadCount

                    };

                }
            )
            .sort(
                compareAdminConversations
            );


    renderAdminConversationList();

    updateAdminMessageUnreadBadge();

}


// ========================================
// COMPARE ADMIN CONVERSATIONS
// ========================================

function compareAdminConversations(
    conversationA,
    conversationB
) {

    const timeA =
        conversationA.last_message_at ||
        conversationA.latestMessage
            ?.created_at ||
        conversationA.created_at ||
        "";


    const timeB =
        conversationB.last_message_at ||
        conversationB.latestMessage
            ?.created_at ||
        conversationB.created_at ||
        "";


    return (
        new Date(timeB) -
        new Date(timeA)
    );

}


// ========================================
// ADMIN MESSAGE EVENTS
// ========================================

function setupAdminMessageEvents() {

    const launcher =
        document.getElementById(
            "admin-message-launcher"
        );

    const closeButton =
        document.getElementById(
            "admin-message-close"
        );

    const backdrop =
        document.getElementById(
            "admin-message-backdrop"
        );

    const conversationList =
        document.getElementById(
            "admin-conversation-list"
        );

    const form =
        document.getElementById(
            "admin-message-form"
        );

    const input =
        document.getElementById(
            "admin-message-input"
        );

    const mobileBack =
        document.getElementById(
            "admin-message-mobile-back"
        );


    launcher
        ?.addEventListener(
            "click",
            openAdminMessaging
        );


    closeButton
        ?.addEventListener(
            "click",
            closeAdminMessaging
        );


    backdrop
        ?.addEventListener(
            "click",
            closeAdminMessaging
        );


    conversationList
        ?.addEventListener(
            "click",
            event => {

                const button =
                    event.target.closest(
                        "[data-admin-conversation]"
                    );


                if (!button) {
                    return;
                }


                const conversationId =
                    Number(
                        button.dataset
                            .adminConversation
                    );


                if (!conversationId) {
                    return;
                }


                openAdminConversation(
                    conversationId
                );

            }
        );


    form
        ?.addEventListener(
            "submit",
            sendAdminMessage
        );


    input
        ?.addEventListener(
            "input",
            autoResizeAdminMessageInput
        );


    input
        ?.addEventListener(
            "keydown",
            event => {

                if (
                    event.key ===
                        "Enter" &&
                    !event.shiftKey
                ) {

                    event.preventDefault();

                    form?.requestSubmit();

                }

            }
        );


    mobileBack
        ?.addEventListener(
            "click",
            showAdminMessageInbox
        );


    document
        .addEventListener(
            "keydown",
            event => {

                if (
                    event.key ===
                    "Escape"
                ) {

                    closeAdminMessaging();

                }

            }
        );

}


// ========================================
// OPEN ADMIN MESSAGING
// ========================================

function openAdminMessaging() {

    const drawer =
        document.getElementById(
            "admin-message-drawer"
        );

    const launcher =
        document.getElementById(
            "admin-message-launcher"
        );

    const backdrop =
        document.getElementById(
            "admin-message-backdrop"
        );


    drawer
        ?.classList
        .add(
            "is-open"
        );


    backdrop
        ?.classList
        .add(
            "is-open"
        );


    launcher
        ?.setAttribute(
            "aria-expanded",
            "true"
        );


    drawer
        ?.setAttribute(
            "aria-hidden",
            "false"
        );


    document.body.classList.add(
        "admin-messaging-open"
    );


    if (
        activeAdminConversationId
    ) {

        scrollAdminMessagesToBottom();

    }

}


// ========================================
// CLOSE ADMIN MESSAGING
// ========================================

function closeAdminMessaging() {

    const drawer =
        document.getElementById(
            "admin-message-drawer"
        );

    const launcher =
        document.getElementById(
            "admin-message-launcher"
        );

    const backdrop =
        document.getElementById(
            "admin-message-backdrop"
        );


    drawer
        ?.classList
        .remove(
            "is-open"
        );


    backdrop
        ?.classList
        .remove(
            "is-open"
        );


    launcher
        ?.setAttribute(
            "aria-expanded",
            "false"
        );


    drawer
        ?.setAttribute(
            "aria-hidden",
            "true"
        );


    document.body.classList.remove(
        "admin-messaging-open"
    );

}


// ========================================
// RENDER ADMIN CONVERSATION LIST
// ========================================

function renderAdminConversationList() {

    const list =
        document.getElementById(
            "admin-conversation-list"
        );

    const count =
        document.getElementById(
            "admin-message-inbox-count"
        );


    if (
        !list ||
        !count
    ) {
        return;
    }


    count.textContent =
        `${adminConversations.length} ${

            adminConversations.length ===
            1

                ? "conversation"

                : "conversations"

        }`;


    list.innerHTML =
        "";


    if (
        adminConversations.length ===
        0
    ) {

        const empty =
            document.createElement(
                "div"
            );


        empty.className =
            "admin-message-empty";


        empty.textContent =
            "No client conversations yet.";


        list.appendChild(
            empty
        );


        return;

    }


    adminConversations
        .forEach(
            conversation => {

                const button =
                    document.createElement(
                        "button"
                    );


                button.type =
                    "button";


                button.className =
                    "admin-conversation-item";


                if (
                    Number(
                        activeAdminConversationId
                    ) ===
                    Number(
                        conversation.id
                    )
                ) {

                    button.classList.add(
                        "is-active"
                    );

                }


                if (
                    conversation.unreadCount >
                    0
                ) {

                    button.classList.add(
                        "has-unread"
                    );

                }


                button.dataset
                    .adminConversation =
                    conversation.id;


                const top =
                    document.createElement(
                        "div"
                    );


                top.className =
                    "admin-conversation-item-top";


                const name =
                    document.createElement(
                        "strong"
                    );


                name.textContent =
                    conversation.client
                        ?.full_name ||
                    conversation.client
                        ?.email ||
                    "Client";


                top.appendChild(
                    name
                );


                if (
                    conversation.unreadCount >
                    0
                ) {

                    const badge =
                        document.createElement(
                            "span"
                        );


                    badge.className =
                        "admin-conversation-unread";


                    badge.textContent =
                        conversation.unreadCount >
                        99

                            ? "99+"

                            : String(
                                conversation.unreadCount
                            );


                    top.appendChild(
                        badge
                    );

                }


                const preview =
                    document.createElement(
                        "span"
                    );


                preview.className =
                    "admin-conversation-preview";


                preview.textContent =
                    conversation.latestMessage
                        ?.body ||
                    "No messages yet";


                const time =
                    document.createElement(
                        "span"
                    );


                time.className =
                    "admin-conversation-time";


                time.textContent =
                    formatAdminMessageTime(
                        conversation.latestMessage
                            ?.created_at ||
                        conversation.last_message_at ||
                        conversation.created_at
                    );


                button.append(
                    top,
                    preview,
                    time
                );


                list.appendChild(
                    button
                );

            }
        );

}


// ========================================
// OPEN ADMIN CONVERSATION
// ========================================

async function openAdminConversation(
    conversationId
) {

    const conversation =
        adminConversations.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    conversationId
                )
        );


    if (!conversation) {
        return;
    }


    activeAdminConversationId =
        Number(
            conversationId
        );


    renderAdminConversationList();


    const name =
        document.getElementById(
            "admin-message-client-name"
        );

    const detail =
        document.getElementById(
            "admin-message-client-detail"
        );

    const form =
        document.getElementById(
            "admin-message-form"
        );

    const list =
        document.getElementById(
            "admin-message-list"
        );


    if (name) {

        name.textContent =
            conversation.client
                ?.full_name ||
            conversation.client
                ?.email ||
            "Client";

    }


    if (detail) {

        detail.textContent =
            conversation.client
                ?.phone ||
            conversation.client
                ?.email ||
            "Paws in Stride client";

    }


    if (form) {

        form.style.display =
            "flex";

    }


    if (list) {

        list.innerHTML =
            `

                <div class="admin-message-loading">
                    Loading messages...
                </div>

            `;

    }


    document
        .getElementById(
            "admin-message-drawer"
        )
        ?.classList
        .add(
            "conversation-open"
        );


    try {

        await loadActiveAdminMessages();

        await markAdminMessagesRead();

    } catch (error) {

        console.error(
            "Open admin conversation error:",
            error
        );


        showAdminMessageError(
            "We couldn't load this conversation."
        );

    }

}


// ========================================
// LOAD ACTIVE ADMIN MESSAGES
// ========================================

async function loadActiveAdminMessages() {

    if (
        !activeAdminConversationId
    ) {
        return;
    }


    const {
        data,
        error
    } =
        await supabaseClient
            .from("messages")
            .select(
                `
                id,
                conversation_id,
sender_id,
                    sender_name,
                    body,
                read_at,
                created_at
                `
            )
            .eq(
                "conversation_id",
                activeAdminConversationId
            )
            .order(
                "created_at",
                {
                    ascending: true
                }
            );


    if (error) {

        throw error;

    }


    adminConversationMessages =
        data ||
        [];


    renderActiveAdminMessages();

}


// ========================================
// RENDER ACTIVE ADMIN MESSAGES
// ========================================

function renderActiveAdminMessages() {

    const list =
        document.getElementById(
            "admin-message-list"
        );


    if (!list) {
        return;
    }


    list.innerHTML =
        "";


    if (
        adminConversationMessages.length ===
        0
    ) {

        const empty =
            document.createElement(
                "div"
            );


        empty.className =
            "admin-message-empty";


        empty.textContent =
            "No messages in this conversation yet.";


        list.appendChild(
            empty
        );


        return;

    }


    const conversation =
        adminConversations.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    activeAdminConversationId
                )
        );


    const clientId =
        conversation
            ?.client_id;


    adminConversationMessages
        .forEach(
            message => {

                const sentByMe =
                    message.sender_id ===
                    currentUser.id;

                // Anyone who isn't the client is the team (you or an employee).
                const sentByAdmin =
                    sentByMe ||
                    Boolean(
                        clientId &&
                        message.sender_id !==
                            clientId
                    );


                const row =
                    document.createElement(
                        "div"
                    );


                row.className =
                    `admin-message-row ${
                        sentByAdmin
                            ? "is-admin"
                            : "is-client"
                    }`;


                const sender =
                    document.createElement(
                        "div"
                    );


                sender.className =
                    "admin-message-sender";


                sender.textContent =
                    sentByMe
                        ? "You"
                        : sentByAdmin
                            ? (
                                message.sender_name ||
                                "Paws in Stride"
                            )
                        : (
                            conversation
                                ?.client
                                ?.full_name ||
                            "Client"
                        );


                const bubble =
                    document.createElement(
                        "div"
                    );


                bubble.className =
                    "admin-message-bubble";


                bubble.textContent =
                    message.body;


                const time =
                    document.createElement(
                        "div"
                    );


                time.className =
                    "admin-message-time";


                time.textContent =
                    formatAdminMessageTime(
                        message.created_at
                    );


                row.append(
                    sender,
                    bubble,
                    time
                );


                list.appendChild(
                    row
                );

            }
        );


    scrollAdminMessagesToBottom();

}


// ========================================
// SEND ADMIN MESSAGE
// ========================================

async function sendAdminMessage(
    event
) {

    event.preventDefault();


    if (
        !currentUser ||
        !activeAdminConversationId
    ) {
        return;
    }


    const input =
        document.getElementById(
            "admin-message-input"
        );

    const sendButton =
        document.getElementById(
            "admin-message-send"
        );


    const body =
        input?.value
            ?.trim();


    if (!body) {
        return;
    }


    if (
        body.length >
        5000
    ) {

        showAdminMessageError(
            "Messages cannot be longer than 5,000 characters."
        );

        return;

    }


    clearAdminMessageError();


    if (sendButton) {

        sendButton.disabled =
            true;

    }


    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .from("messages")
                .insert({

                    conversation_id:
                        activeAdminConversationId,

                    sender_id:
                        currentUser.id,

                    body

                })
                .select(
                    `
                    id,
                    conversation_id,
sender_id,
                    sender_name,
                    body,
                    read_at,
                    created_at
                    `
                )
                .single();


        if (error) {

            throw error;

        }


        addAdminMessageIfMissing(
            data
        );


        if (input) {

            input.value =
                "";

            input.style.height =
                "";

            input.focus();

        }


        renderActiveAdminMessages();


        await loadAdminConversations();

    } catch (error) {

        console.error(
            "Send admin message error:",
            error
        );


        showAdminMessageError(
            "We couldn't send your message. Please try again."
        );

    } finally {

        if (sendButton) {

            sendButton.disabled =
                false;

        }

    }

}


// ========================================
// REALTIME ADMIN MESSAGES
// ========================================

function subscribeToAdminMessages() {

    if (
        adminMessageChannel
    ) {
        return;
    }


    adminMessageChannel =
        supabaseClient
            .channel(
                "admin-client-messages"
            )
            .on(
                "postgres_changes",
                {
                    event:
                        "INSERT",

                    schema:
                        "public",

                    table:
                        "messages"
                },
                async payload => {

                    const newMessage =
                        payload.new;


                    if (
                        Number(
                            newMessage
                                .conversation_id
                        ) ===
                        Number(
                            activeAdminConversationId
                        )
                    ) {

                        addAdminMessageIfMissing(
                            newMessage
                        );


                        renderActiveAdminMessages();


                        const drawer =
                            document.getElementById(
                                "admin-message-drawer"
                            );


                        if (
                            drawer
                                ?.classList
                                .contains(
                                    "is-open"
                                ) &&
                            newMessage.sender_id !==
                                currentUser.id
                        ) {

                            await markAdminMessagesRead();

                        }

                    }


                    await loadAdminConversations();

                }
            )
            .subscribe();

}


// ========================================
// ADD ADMIN MESSAGE IF MISSING
// ========================================

function addAdminMessageIfMissing(
    message
) {

    if (!message) {
        return;
    }


    const exists =
        adminConversationMessages.some(
            existingMessage =>
                Number(
                    existingMessage.id
                ) ===
                Number(
                    message.id
                )
        );


    if (exists) {
        return;
    }


    adminConversationMessages.push(
        message
    );


    adminConversationMessages.sort(
        (
            messageA,
            messageB
        ) =>
            new Date(
                messageA.created_at
            ) -
            new Date(
                messageB.created_at
            )
    );

}


// ========================================
// MARK ADMIN MESSAGES READ
// ========================================

async function markAdminMessagesRead() {

    if (
        !activeAdminConversationId ||
        !currentUser
    ) {
        return;
    }


    const activeClientId =
        adminConversations.find(
            item =>
                Number(item.id) ===
                Number(activeAdminConversationId)
        )?.client_id;

    const unreadMessages =
        adminConversationMessages.filter(
            message =>
                message.sender_id ===
                    activeClientId &&
                !message.read_at
        );


    if (
        unreadMessages.length ===
        0
    ) {

        updateAdminMessageUnreadBadge();

        return;

    }


    const now =
        new Date()
            .toISOString();


    const {
        error
    } =
        await supabaseClient
            .from("messages")
            .update({
                read_at:
                    now
            })
            .eq(
                "conversation_id",
                activeAdminConversationId
            )
            .eq(
                "sender_id",
                activeClientId
            )
            .is(
                "read_at",
                null
            );


    if (error) {

        console.error(
            "Mark admin messages read error:",
            error
        );

        return;

    }


    adminConversationMessages =
        adminConversationMessages.map(
            message => {

                if (
                    message.sender_id ===
                        activeClientId &&
                    !message.read_at
                ) {
                    return {
                        ...message,
                        read_at:
                            now
                    };

                }


                return message;

            }
        );


    const conversation =
        adminConversations.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    activeAdminConversationId
                )
        );


    if (conversation) {

        conversation.unreadCount =
            0;

    }


    renderAdminConversationList();

    updateAdminMessageUnreadBadge();

}


// ========================================
// ADMIN UNREAD BADGE
// ========================================

function updateAdminMessageUnreadBadge() {

    const badge =
        document.getElementById(
            "admin-message-unread-badge"
        );


    if (!badge) {
        return;
    }


    const unreadCount =
        adminConversations.reduce(
            (
                total,
                conversation
            ) =>
                total +
                (
                    conversation
                        .unreadCount ||
                    0
                ),
            0
        );


    if (
        unreadCount <=
        0
    ) {

        badge.style.display =
            "none";

        badge.textContent =
            "0";

        return;

    }


    badge.textContent =
        unreadCount > 99
            ? "99+"
            : String(
                unreadCount
            );


    badge.style.display =
        "block";

}


// ========================================
// SHOW ADMIN MESSAGE INBOX
// ========================================

function showAdminMessageInbox() {

    document
        .getElementById(
            "admin-message-drawer"
        )
        ?.classList
        .remove(
            "conversation-open"
        );

}


// ========================================
// FORMAT ADMIN MESSAGE TIME
// ========================================

function formatAdminMessageTime(
    timestamp
) {

    if (!timestamp) {
        return "";
    }


    const date =
        new Date(
            timestamp
        );


    const now =
        new Date();


    const sameDay =
        date.getFullYear() ===
            now.getFullYear() &&
        date.getMonth() ===
            now.getMonth() &&
        date.getDate() ===
            now.getDate();


    if (sameDay) {

        return date
            .toLocaleTimeString(
                [],
                {
                    hour:
                        "numeric",

                    minute:
                        "2-digit"
                }
            );

    }


    return date
        .toLocaleString(
            [],
            {
                month:
                    "short",

                day:
                    "numeric",

                hour:
                    "numeric",

                minute:
                    "2-digit"
            }
        );

}


// ========================================
// AUTO RESIZE ADMIN MESSAGE INPUT
// ========================================

function autoResizeAdminMessageInput(
    event
) {

    const input =
        event.target;


    input.style.height =
        "auto";


    input.style.height =
        `${Math.min(
            input.scrollHeight,
            120
        )}px`;

}


// ========================================
// SCROLL ADMIN MESSAGES
// ========================================

function scrollAdminMessagesToBottom() {

    const list =
        document.getElementById(
            "admin-message-list"
        );


    if (!list) {
        return;
    }


    window.requestAnimationFrame(
        () => {

            list.scrollTop =
                list.scrollHeight;

        }
    );

}


// ========================================
// ADMIN MESSAGE ERROR
// ========================================

function showAdminMessageError(
    message
) {

    const errorElement =
        document.getElementById(
            "admin-message-error"
        );


    if (!errorElement) {
        return;
    }


    errorElement.textContent =
        message;


    errorElement.style.display =
        "block";

}


// ========================================
// CLEAR ADMIN MESSAGE ERROR
// ========================================

function clearAdminMessageError() {

    const errorElement =
        document.getElementById(
            "admin-message-error"
        );


    if (!errorElement) {
        return;
    }


    errorElement.textContent =
        "";


    errorElement.style.display =
        "none";

}


// ========================================
// TODAY SUMMARY FORMAT
// ========================================

function formatAdminSummaryDuration(
    totalSeconds
) {

    const safeSeconds =
        Math.max(
            0,
            Math.floor(
                Number(
                    totalSeconds ||
                    0
                )
            )
        );


    const hours =
        Math.floor(
            safeSeconds /
            3600
        );


    const minutes =
        Math.floor(
            (
                safeSeconds %
                3600
            ) /
            60
        );


    if (
        hours >
        0
    ) {

        return `${hours}h ${minutes}m`;

    }


    return `${minutes}m`;

}


// ========================================
// RENDER TODAY SUMMARY
// ========================================

function renderAdminTodaySummary() {


    const totalVisitsElement =
        document.getElementById(
            "admin-summary-total-visits"
        );


    if (
        !totalVisitsElement
    ) {

        return;

    }


    // ========================================
    // TODAY
    // ========================================

    const today =
        getLocalDateString();


    const now =
        Date.now();


    const dateElement =
        document.getElementById(
            "admin-today-date"
        );


    if (
        dateElement
    ) {

        dateElement.textContent =
            new Date(
                `${today}T12:00:00`
            )
                .toLocaleDateString(
                    "en-US",
                    {
                        weekday:
                            "long",

                        month:
                            "long",

                        day:
                            "numeric",

                        year:
                            "numeric"
                    }
                );

    }


    // ========================================
    // TODAY'S VISITS
    // ========================================

    const todayVisits =
        allVisits.filter(
            visit => {

                const status =
                    String(
                        visit.status ||
                        ""
                    )
                        .trim()
                        .toLowerCase();


                return (
                    visit.visit_date ===
                        today &&
                    status !==
                        "cancelled"
                );

            }
        );


    totalVisitsElement.textContent =
        todayVisits.length;


    // ========================================
    // SERVICE BREAKDOWN
    // ========================================

    let walkCount =
        0;


    let dropInCount =
        0;


    let otherCount =
        0;


    todayVisits.forEach(
        visit => {

            const serviceName =
                String(
                    visit.service_name ||
                    visit.service_type ||
                    ""
                )
                    .trim()
                    .toLowerCase();


            if (
                serviceName.includes(
                    "walk"
                )
            ) {

                walkCount +=
                    1;


                return;

            }


            if (
                serviceName.includes(
                    "drop"
                ) ||
                serviceName.includes(
                    "check-in"
                ) ||
                serviceName.includes(
                    "check in"
                )
            ) {

                dropInCount +=
                    1;


                return;

            }


            otherCount +=
                1;

        }
    );


    const serviceParts =
        [];


    if (
        walkCount >
        0
    ) {

        serviceParts.push(
            `${walkCount} ${
                walkCount ===
                1

                    ? "walk"

                    : "walks"
            }`
        );

    }


    if (
        dropInCount >
        0
    ) {

        serviceParts.push(
            `${dropInCount} ${
                dropInCount ===
                1

                    ? "drop-in"

                    : "drop-ins"
            }`
        );

    }


    if (
        otherCount >
        0
    ) {

        serviceParts.push(
            `${otherCount} other ${
                otherCount ===
                1

                    ? "service"

                    : "services"
            }`
        );

    }


    const serviceBreakdownElement =
        document.getElementById(
            "admin-summary-service-breakdown"
        );


    if (
        serviceBreakdownElement
    ) {

        serviceBreakdownElement.textContent =
            serviceParts.length >
            0

                ? serviceParts.join(
                    " • "
                )

                : "No services scheduled";

    }


    // ========================================
    // VISIT PROGRESS
    // ========================================

    let completedVisits =
        0;


    let inProgressVisits =
        0;


    let remainingVisits =
        0;


    let totalVisitSeconds =
        0;


    todayVisits.forEach(
        visit => {

            const progress =
                getVisitProgressInfo(
                    visit
                );


            if (
                progress.state ===
                "completed"
            ) {

                completedVisits +=
                    1;

            } else if (
                progress.state ===
                "checked_in"
            ) {

                inProgressVisits +=
                    1;

            } else {

                remainingVisits +=
                    1;

            }


            // ========================================
            // VISIT TIME
            // ========================================

            if (
                !progress.checkedInAt
            ) {

                return;

            }


            const startedAt =
                new Date(
                    progress.checkedInAt
                )
                    .getTime();


            if (
                !Number.isFinite(
                    startedAt
                )
            ) {

                return;

            }


            let endedAt =
                null;


            if (
                progress.state ===
                "completed" &&
                progress.completedAt
            ) {

                endedAt =
                    new Date(
                        progress.completedAt
                    )
                        .getTime();

            } else if (
                progress.state ===
                "checked_in"
            ) {

                endedAt =
                    now;

            }


            if (
                !Number.isFinite(
                    endedAt
                ) ||
                endedAt <
                    startedAt
            ) {

                return;

            }


            totalVisitSeconds +=
                Math.floor(
                    (
                        endedAt -
                        startedAt
                    ) /
                    1000
                );

        }
    );


    const completedElement =
        document.getElementById(
            "admin-summary-completed-visits"
        );


    const inProgressElement =
        document.getElementById(
            "admin-summary-in-progress-visits"
        );


    const remainingElement =
        document.getElementById(
            "admin-summary-remaining-visits"
        );


    const visitTimeElement =
        document.getElementById(
            "admin-summary-visit-time"
        );


    if (
        completedElement
    ) {

        completedElement.textContent =
            `${completedVisits} / ${todayVisits.length}`;

    }


    if (
        inProgressElement
    ) {

        inProgressElement.textContent =
            inProgressVisits;

    }


    if (
        remainingElement
    ) {

        remainingElement.textContent =
            remainingVisits;

    }


    if (
        visitTimeElement
    ) {

        visitTimeElement.textContent =
            formatAdminSummaryDuration(
                totalVisitSeconds
            );

    }


    // ========================================
    // TODAY'S WALK DATA
    // ========================================

    const todayVisitIds =
        new Set(
            todayVisits.map(
                visit =>
                    Number(
                        visit.id
                    )
            )
        );


    const walksByVisit =
        new Map();


    allVisitWalks.forEach(
        walk => {

            const visitId =
                Number(
                    walk.visit_id
                );


            if (
                !todayVisitIds.has(
                    visitId
                )
            ) {

                return;

            }


            const existingWalk =
                walksByVisit.get(
                    visitId
                );


            if (
                !existingWalk
            ) {

                walksByVisit.set(
                    visitId,
                    walk
                );


                return;

            }


            const existingStatus =
                String(
                    existingWalk.status ||
                    ""
                )
                    .trim()
                    .toLowerCase();


            const nextStatus =
                String(
                    walk.status ||
                    ""
                )
                    .trim()
                    .toLowerCase();


            if (
                existingStatus !==
                    "completed" &&
                nextStatus ===
                    "completed"
            ) {

                walksByVisit.set(
                    visitId,
                    walk
                );

            }

        }
    );


    let totalWalkSeconds =
        0;


    let totalWalkDistanceMeters =
        0;


    walksByVisit.forEach(
        walk => {

            const walkStatus =
                String(
                    walk.status ||
                    ""
                )
                    .trim()
                    .toLowerCase();


            let distanceMeters =
                Number(
                    walk.distance_meters ||
                    0
                );


            let durationSeconds =
                Number(
                    walk.duration_seconds ||
                    0
                );


            const isActiveTracker =
                activeWalkGpsTracker &&
                Number(
                    activeWalkGpsTracker.walkId
                ) ===
                Number(
                    walk.id
                );


            if (
                isActiveTracker
            ) {

                distanceMeters =
                    Math.max(
                        distanceMeters,
                        Number(
                            activeWalkGpsTracker
                                .distanceMeters ||
                            0
                        )
                    );


                durationSeconds =
                    Math.max(
                        durationSeconds,
                        Math.floor(
                            (
                                now -
                                activeWalkGpsTracker
                                    .startedAt
                            ) /
                            1000
                        )
                    );

            } else if (
                walkStatus ===
                    "in_progress" &&
                walk.started_at
            ) {

                const walkStartedAt =
                    new Date(
                        walk.started_at
                    )
                        .getTime();


                if (
                    Number.isFinite(
                        walkStartedAt
                    ) &&
                    now >=
                        walkStartedAt
                ) {

                    durationSeconds =
                        Math.max(
                            durationSeconds,
                            Math.floor(
                                (
                                    now -
                                    walkStartedAt
                                ) /
                                1000
                            )
                        );

                }

            }


            totalWalkDistanceMeters +=
                Math.max(
                    0,
                    distanceMeters
                );


            totalWalkSeconds +=
                Math.max(
                    0,
                    durationSeconds
                );

        }
    );


    const walkDistanceElement =
        document.getElementById(
            "admin-summary-walk-distance"
        );


    const walkTimeElement =
        document.getElementById(
            "admin-summary-walk-time"
        );


    if (
        walkDistanceElement
    ) {

        walkDistanceElement.textContent =
            `${
                (
                    totalWalkDistanceMeters /
                    1609.344
                )
                    .toFixed(
                        2
                    )
            } mi`;

    }


    if (
        walkTimeElement
    ) {

        walkTimeElement.textContent =
            formatAdminSummaryDuration(
                totalWalkSeconds
            );

    }

}


// ========================================
// RENDER NEEDS ATTENTION
// ========================================

function renderAdminNeedsAttention() {


    const section =
        document.getElementById(
            "admin-needs-attention"
        );


    const list =
        document.getElementById(
            "admin-needs-attention-list"
        );


    const countElement =
        document.getElementById(
            "admin-needs-attention-count"
        );


    if (
        !section ||
        !list ||
        !countElement
    ) {

        return;

    }


    const today =
        getLocalDateString();


    // ========================================
    // COMPLETED VISITS MISSING REPORTS
    // ========================================

    const missingReportVisits =
        allVisits
            .filter(
                visit => {

                    const status =
                        String(
                            visit.status || ""
                        )
                            .trim()
                            .toLowerCase();

                    const serviceType =
                        String(
                            visit.service_type || ""
                        )
                            .trim()
                            .toLowerCase();

                    // Meet & Greets, boarding and pet sits do not require ordinary visit reports
                    // (a stay and a sit are told through their updates).

                    if (
                        isAdminBoardingService(visit) ||
                        isAdminPetSittingService(visit) ||
                        isMeetAndGreetService(visit) ||
                        serviceType === "meet_greet"
                    ) {
                        return false;
                    }

                    if (
                        visit.visit_date !== today ||
                        status === "cancelled"
                    ) {
                        return false;
                    }

                    const progress =
                        getVisitProgressInfo(visit);

                    if (
                        progress.state !== "completed"
                    ) {
                        return false;
                    }

                    const hasReport =
                        allVisitReports.some(
                            report =>
                                Number(report.visit_id) ===
                                Number(visit.id)
                        );

                    return !hasReport;

                }
            )
            .sort(
                compareAdminVisits
            );
    
    // ========================================
    // NOTHING NEEDS ATTENTION
    // ========================================

    if (
        missingReportVisits.length ===
        0
    ) {

        section.hidden =
            true;


        countElement.textContent =
            "0";


        list.innerHTML =
            "";


        return;

    }


    // ========================================
    // SHOW ACTION CENTER
    // ========================================

    section.hidden =
        false;


    countElement.textContent =
        missingReportVisits.length;


    list.innerHTML =
        missingReportVisits
            .map(
                visit => {


                    const client =
                        allProfiles.find(
                            profile =>
                                profile.id ===
                                visit.client_id
                        );


                    const clientName =
                        client?.full_name ||
                        client?.email ||
                        "Client";


                    const serviceName =
                        visit.service_name ||
                        visit.service_type ||
                        "Service";


                    const timeWindow =
                        visit.time_window ||
                        "Time not set";


                    return `

                        <article class="admin-attention-item">


                            <div class="admin-attention-item-main">


                                <span class="admin-attention-item-icon">

                                    <svg
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <path d="M6 3h9l3 3v15H6z"></path>
                                        <path d="M9 11h6"></path>
                                        <path d="M9 15h6"></path>
                                        <path d="M9 7h3"></path>
                                    </svg>

                                </span>


                                <div class="admin-attention-item-copy">

                                    <strong>
                                        Visit report needed
                                    </strong>

                                    <span>
                                        ${escapeHtml(
                                            clientName
                                        )}
                                        •
                                        ${escapeHtml(
                                            serviceName
                                        )}
                                        •
                                        ${escapeHtml(
                                            timeWindow
                                        )}
                                    </span>

                                </div>


                            </div>


                            <button
                                type="button"
                                class="admin-attention-action"
                                data-admin-attention-action="visit-report"
                                data-visit-id="${visit.id}"
                                data-visit-date="${escapeHtml(
                                    visit.visit_date
                                )}"
                            >
                                Add Report
                            </button>


                        </article>

                    `;

                }
            )
            .join("");

}

// ========================================
// NEEDS ATTENTION ACTIONS
// ========================================

const adminNeedsAttentionList =
    document.getElementById(
        "admin-needs-attention-list"
    );


adminNeedsAttentionList
    ?.addEventListener(
        "click",
        async event => {


            const button =
                event.target.closest(
                    "[data-admin-attention-action]"
                );


            if (
                !button
            ) {

                return;

            }


            const action =
                button.dataset
                    .adminAttentionAction;


            const visitId =
                Number(
                    button.dataset
                        .visitId
                );


            const visitDate =
                button.dataset
                    .visitDate;


            if (
                action !==
                    "visit-report" ||
                !visitId ||
                !visitDate
            ) {

                return;

            }


            // ========================================
            // MOVE CALENDAR TO VISIT DATE
            // ========================================

            const visitDateObject =
                parseLocalDate(
                    visitDate
                );


            selectedAdminDate =
                visitDate;


            adminCalendarYear =
                visitDateObject
                    .getFullYear();


            adminCalendarMonth =
                visitDateObject
                    .getMonth();


            // ========================================
            // OPEN SCHEDULE SCREEN
            // ========================================

            showAdminAppScreen(
                "schedule"
            );


            // ========================================
            // OPEN VISIT REPORT
            // ========================================

            await openAdminVisitReport(
                visitId
            );


            // ========================================
            // SCROLL REPORT INTO VIEW
            // ========================================

            const reportMount =
                document.getElementById(
                    `admin-visit-report-${visitId}`
                );


            reportMount
                ?.scrollIntoView({
                    behavior:
                        "smooth",

                    block:
                        "center"
                });


        }
    );


// ========================================
// FINANCIAL SNAPSHOT
// ========================================

function getAdminFinancialVisitMinutes(visit) {
    // Outside income entries (admin-outside-income.js) carry their own length.
    if (visit?.is_outside_income) return Number(visit.outside_minutes) || 60;
    const actual = getVisitDurationMinutes(visit);
    if (Number.isFinite(actual) && actual >= 0) return actual;
    const text = [visit.service_name, visit.service_type, visit.service_option]
        .filter(Boolean).join(' ').replace(/[_-]+/g, ' ').toLowerCase();
    if (/\bmeet\s*(?:&|and)?\s*greet\b/.test(text)) return 15;
    if (text.includes('60')) return 60;
    if (text.includes('30')) return 30;
    return 15;
}

function getAdminWeekDateRange() {
    const today = parseLocalDate(getLocalDateString());
    const monday = new Date(today);
    monday.setDate(today.getDate() - (today.getDay() === 0 ? 6 : today.getDay() - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const key = date => makeDateString(date.getFullYear(), date.getMonth(), date.getDate());
    return { start: key(monday), end: key(sunday) };
}

function getAdminFinancialVisits(startDate, endDate) {
    // Plus clients paid outside the app (admin-outside-income.js), money only.
    const outside = window.PisOutsideIncome?.visitsBetween(startDate, endDate) || [];
    return allVisits.filter(visit => visit.visit_date >= startDate &&
        visit.visit_date <= endDate &&
        String(visit.status || '').toLowerCase() !== 'cancelled').concat(outside);
}

function getAdminFinancialRevenue(visits) {
    return visits.reduce((total, visit) => total + Number(visit.price || 0), 0);
}

function formatAdminFinancialCurrency(amount) {
    return Number(amount || 0).toLocaleString('en-US', {
        style: 'currency', currency: 'USD', maximumFractionDigits: 0,
        minimumFractionDigits: 0
    });
}

function formatAdminFinancialTime(totalMinutes) {
    const minutes = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function isAdminDrivingService(visit) {
    const normalize = value => String(value || '').toLowerCase()
        .replace(/[_-]+/g, ' ').replace(/&/g, ' and ').replace(/\s+/g, ' ').trim();
    return [visit.service_type, visit.service_name].some(value =>
        /^(dog walking|drop in(?: visit)?|meet(?: and)? greet)(?:\s|$)/.test(normalize(value)));
}

let adminDriveEstimateCache = {
    key: '', rows: [], ready: false, error: '', fetchedAt: 0, request: null
};

function refreshAdminDriveEstimates(force = false) {
    if (!currentUser?.id) return Promise.resolve();
    const today = getLocalDateString();
    const key = `${currentUser.id}:${today}`;
    if (adminDriveEstimateCache.key !== key) {
        adminDriveEstimateCache = {
            key, rows: [], ready: false, error: '', fetchedAt: 0, request: null
        };
    }
    const cache = adminDriveEstimateCache;
    if (cache.request) return cache.request;
    if (!force && Date.now() - cache.fetchedAt < 15000) return Promise.resolve();
    cache.fetchedAt = Date.now();
    cache.request = (async () => {
        try {
            const { data, error } = await supabaseClient
                .from('admin_route_drive_estimates')
                .select('visit_id, visit_date, drive_seconds, locked_at')
                .eq('admin_id', currentUser.id)
                .eq('visit_date', today);
            if (error) throw error;
            cache.rows = data || [];
            cache.ready = true;
            cache.error = '';
        } catch (error) {
            cache.ready = false;
            cache.error = error?.message || 'Unable to load driving estimates.';
            console.error('Saved route estimates:', error);
        } finally {
            cache.request = null;
            cache.fetchedAt = Date.now();
            if (adminDriveEstimateCache === cache) renderAdminFinancialSnapshot();
        }
    })();
    return cache.request;
}

function renderAdminFinancialSnapshot() {
    const revenueElement = document.getElementById('admin-financial-today-revenue');
    const weekElement = document.getElementById('admin-financial-week-revenue');
    const rateElement = document.getElementById('admin-financial-hourly-rate');
    const detailElement = document.getElementById('admin-financial-hourly-detail');
    if (!revenueElement || !weekElement || !rateElement || !detailElement) return;

    void refreshAdminDriveEstimates();
    const today = getLocalDateString();
    const visits = getAdminFinancialVisits(today, today);
    const week = getAdminWeekDateRange();
    revenueElement.textContent = formatAdminFinancialCurrency(getAdminFinancialRevenue(visits));
    weekElement.textContent = formatAdminFinancialCurrency(
        getAdminFinancialRevenue(getAdminFinancialVisits(week.start, week.end)));

    // Today's hourly rate so far: money from finished work divided by the time it took
    // (time at the visits plus the drive to each one).
    //   - Overnight boarding is left out: it isn't hourly work.
    //   - Visits assigned to an employee are their time, not yours.
    //   - Outside income for today (admin-outside-income.js) counts: it has a price and a length
    //     but no check-in, so it counts for the whole day. Its boarding type arrives as boarding
    //     and is left out like any other boarding.
    const isDone = visit => Boolean(visit.completed_at) ||
        String(visit.status || '').toLowerCase() === 'completed';
    const hourly = visits.filter(visit => !isAdminBoardingService(visit));
    const outside = hourly.filter(visit => visit.is_outside_income);
    const worked = hourly.filter(visit => !visit.is_outside_income &&
        (!visit.assigned_to || visit.assigned_to === currentUser?.id) &&
        (visit.checked_in_at || isDone(visit)));
    const completed = worked.filter(isDone);
    const visitRevenue = getAdminFinancialRevenue(completed);
    const outsideRevenue = getAdminFinancialRevenue(outside);
    const outsideMinutes = outside.reduce((total, visit) => total + getAdminFinancialVisitMinutes(visit), 0);
    let actualMinutes = 0;
    let estimatedMinutes = 0;
    for (const visit of worked) {
        const start = Date.parse(visit.checked_in_at || '');
        const done = completed.includes(visit);
        const end = done ? Date.parse(visit.completed_at || '') : Date.now();
        if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
            actualMinutes += (end - start) / 60000;
        } else if (done) {
            estimatedMinutes += getAdminFinancialVisitMinutes(visit);
        }
    }
    // Driving: the estimate kept for each stop when its route was worked out (every morning by
    // itself, or with Recalculate). A stop no route covered is left out and mentioned; it no
    // longer hides the whole rate.
    const cache = adminDriveEstimateCache;
    const rows = new Map(cache.rows.map(row => [String(row.visit_id), row.drive_seconds]));
    const plannedLegs = new Map((readAdminSavedRoute()?.stops || [])
        .map(stop => [String(stop.id), stop.drive_seconds_from_previous]));
    const seconds = value => (value === null || value === undefined || value === '' ||
        !Number.isFinite(Number(value)) || Number(value) < 0 ? null : Number(value));
    const reached = worked.filter(isAdminDrivingService);
    let driveSeconds = 0;
    let unknownLegs = 0;
    for (const visit of reached) {
        const leg = seconds(rows.get(String(visit.id))) ?? seconds(plannedLegs.get(String(visit.id)));
        if (leg === null) unknownLegs++; else driveSeconds += leg;
    }
    const visitMinutes = actualMinutes + estimatedMinutes;
    const totalMinutes = visitMinutes + outsideMinutes + driveSeconds / 60;
    const earned = visitRevenue + outsideRevenue;
    const moneyText = [
        completed.length ? `${formatAdminFinancialCurrency(visitRevenue)} completed revenue` : '',
        outside.length ? `${formatAdminFinancialCurrency(outsideRevenue)} outside income` : ''
    ].filter(Boolean).join(' + ');
    const timeParts = [
        [
            worked.length ? `${formatAdminFinancialTime(visitMinutes)} visits` +
                (estimatedMinutes ? ` (${formatAdminFinancialTime(estimatedMinutes)} estimated)` : '') : '',
            outside.length ? `${formatAdminFinancialTime(outsideMinutes)} outside` : ''
        ].filter(Boolean).join(' + '),
        reached.length && unknownLegs < reached.length ? `${formatAdminFinancialTime(driveSeconds / 60)} estimated driving` : '',
        unknownLegs ? `drive time left out for ${unknownLegs} ${unknownLegs === 1 ? 'stop' : 'stops'}` : ''
    ].filter(Boolean);
    if (!worked.length && !outside.length) {
        rateElement.textContent = '—';
        setAdminFinancialDetail(detailElement, ['Your hourly rate will appear after completing a visit.']);
    } else if (unknownLegs && !cache.ready && !cache.error) {
        rateElement.textContent = '—';
        setAdminFinancialDetail(detailElement, ['Loading saved driving time…']);
    } else if ((!completed.length && !outside.length) || totalMinutes <= 0) {
        rateElement.textContent = '—';
        setAdminFinancialDetail(detailElement, [...timeParts, 'First visit in progress']);
    } else {
        rateElement.textContent = `${formatAdminFinancialCurrency(earned / (totalMinutes / 60))}/hr`;
        setAdminFinancialDetail(detailElement, [moneyText, ...timeParts]);
    }
}
// The line under the hourly rate, one piece at a time: the money, the time, the driving. Each piece
// is its own element so a phone can give each its own line (admin-polish.js) and a wide screen
// can keep them on one line with dots between. A piece that adds two things ("$76 completed
// revenue + $293 outside income") only ever breaks at the plus sign.
function setAdminFinancialDetail(element, parts) {
    const list = parts.filter(Boolean);
    const text = list.join(' • ');
    if (element.textContent === text && (list.length < 2 || element.querySelector('.pis-rate-part'))) return;
    const nodes = [];
    list.forEach((part, index) => {
        if (index) {
            const dot = document.createElement('span');
            dot.className = 'pis-rate-dot';
            dot.textContent = ' • ';
            nodes.push(dot);
        }
        const piece = document.createElement('span');
        piece.className = 'pis-rate-part';
        part.split(' + ').forEach((term, termIndex) => {
            const item = document.createElement('span');
            item.className = 'pis-rate-term';
            item.textContent = termIndex ? `+ ${term}` : term;
            if (termIndex) piece.append(' ');
            piece.append(item);
        });
        nodes.push(piece);
    });
    element.replaceChildren(...nodes);
}
// Refresh the rate while Home is visible, including after returning from Maps.
window.addEventListener('focus', () => {
    if (currentUser?.id) void refreshAdminDriveEstimates(true);
});
setInterval(() => {
    if (currentUser?.id && activeAdminScreen === 'home' && !document.hidden) {
        renderAdminFinancialSnapshot();
    }
}, 15000);

// ========================================
// BEST VISIT ROUTE STATE
// ========================================

let adminBestRoutePlan =
    null;


let adminBestRouteLoading =
    false;


let adminBestRouteMap =
    null;


let adminBestRouteMarkers =
    new Map();


let adminBestRouteInfoWindows =
    new Map();

// ========================================
// SAVED DAILY ROUTE
// ========================================

let adminSavedRoute = null;
let adminSavedRouteKey = null;

function getAdminSavedRouteKey() {
    return currentUser?.id
        ? `pis-admin-route-v1:${currentUser.id}:${getLocalDateString()}`
        : null;
}

function getAdminRouteVisitFingerprint(visit) {
    return JSON.stringify([
        visit.visit_date, visit.time_window,
        getAdminRouteVisitAddress(visit), getAdminRouteDurationMinutes(visit)
    ]);
}

function readAdminSavedRoute() {
    const key = getAdminSavedRouteKey();
    if (key !== adminSavedRouteKey) {
        adminSavedRouteKey = key;
        adminSavedRoute = null;
        if (key) {
            try {
                const saved = JSON.parse(localStorage.getItem(key) || 'null');
                if (saved?.success && Array.isArray(saved.stops) &&
                    saved.owner_id === currentUser.id &&
                    saved.route_date === getLocalDateString()) {
                    adminSavedRoute = saved;
                }
            } catch (error) {
                console.warn('Saved route could not be read:', error);
            }
        }
    }
    return adminSavedRoute;
}

function saveAdminDailyRoute(plan) {
    const key = getAdminSavedRouteKey();
    if (!key) return;
    adminSavedRouteKey = key;
    adminSavedRoute = {
        ...plan,
        owner_id: currentUser.id,
        route_date: getLocalDateString(),
        visit_fingerprints: Object.fromEntries(
            getAdminRemainingRouteVisits().map(v => [
                String(v.id), getAdminRouteVisitFingerprint(v)
            ])
        )
    };
    try {
        localStorage.setItem(key, JSON.stringify(adminSavedRoute));
    } catch (error) {
        console.error('Route could not be saved on this device:', error);
        (window.pisNotice || window.alert)('The route is ready, but this phone could not save it for reopening.');
    }
}

function syncAdminSavedRoute() {
    const saved = readAdminSavedRoute();
    if (!saved) {
        adminBestRoutePlan = null;
        return;
    }
    const remaining = getAdminRemainingRouteVisits();
    const byId = new Map(remaining.map(v => [String(v.id), v]));
    const known = new Set(saved.stops.map(s => String(s.id)));
    const retained = saved.stops.filter(s => byId.has(String(s.id)));
    const added = remaining.filter(v => !known.has(String(v.id)));
    const changed = retained.some(s =>
        saved.visit_fingerprints?.[String(s.id)] !==
            getAdminRouteVisitFingerprint(byId.get(String(s.id)))
    );
    const firstIndex = retained.length ? saved.stops.indexOf(retained[0]) : saved.stops.length;
    const suffix = saved.stops.slice(firstIndex);
    const consecutive = suffix.length === retained.length &&
        suffix.every((s, i) => String(s.id) === String(retained[i].id));
    const progressed = retained.length !== saved.stops.length;
    const prefixCompleted = saved.stops.slice(0, firstIndex).every(stop => {
        const visit = allVisits.find(v => String(v.id) === String(stop.id));
        return Boolean(visit?.completed_at || visit?.status === 'completed');
    });
    const estimatesValid = consecutive && prefixCompleted && !changed && !added.length;
    const stops = retained.map(s => {
        const visit = byId.get(String(s.id));
        const edited = saved.visit_fingerprints?.[String(s.id)] !==
            getAdminRouteVisitFingerprint(visit);
        return {
            ...s, label: getAdminRouteClientName(visit),
            address: getAdminRouteVisitAddress(visit),
            formatted_address: getAdminRouteVisitAddress(visit),
            time_window: visit.time_window,
            scheduled_start: edited ? null : s.scheduled_start,
            latitude: edited ? null : s.latitude,
            longitude: edited ? null : s.longitude
        };
    });
    for (const visit of added) {
        stops.push({
            id: visit.id, label: getAdminRouteClientName(visit),
            address: getAdminRouteVisitAddress(visit),
            time_window: visit.time_window, not_optimized: true
        });
    }
    let start = saved.start;
    if (firstIndex > 0 && consecutive) {
        const previous = saved.stops[firstIndex - 1];
        const visit = allVisits.find(v => String(v.id) === String(previous.id));
        if ((visit?.completed_at || visit?.status === 'completed') &&
            previous.latitude != null && previous.longitude != null) {
            start = { latitude: previous.latitude, longitude: previous.longitude };
        }
    }
    adminBestRoutePlan = {
        ...saved, start,
        stops: stops.map((s, i) => ({ ...s, order: i + 1 })),
        route_polyline: progressed || changed || added.length ? '' : saved.route_polyline,
        vehicle_start_time: progressed || changed || added.length ? null : saved.vehicle_start_time,
        metrics: estimatesValid ? {
            ...saved.metrics,
            travel_seconds: retained.reduce((sum, s) => sum + Number(s.drive_seconds_from_previous || 0), 0),
            distance_miles: retained.reduce((sum, s) => sum + Number(s.drive_distance_meters_from_previous || 0), 0) / 1609.344
        } : null,
        saved_route_changed: changed || added.length > 0 || !consecutive || !prefixCompleted,
        saved_route_progressed: progressed,
        visit_signature: getAdminRemainingRouteSignature()
    };
}


// ========================================
// ROUTE START ADDRESS
// ========================================

function getAdminRouteStartAddress() {


    const household =
        currentHousehold ||
        {};


    const addressParts =
        [];


    if (
        household.street_address
    ) {

        addressParts.push(
            household.street_address
        );

    }


    if (
        household.address_line_2
    ) {

        addressParts.push(
            household.address_line_2
        );

    }


    const cityState =
        [
            household.city,
            household.state
        ]
            .filter(
                Boolean
            )
            .join(
                ", "
            );


    const cityStateZip =
        `${cityState}${
            household.zip_code
                ? ` ${household.zip_code}`
                : ""
        }`
            .trim();


    if (
        cityStateZip
    ) {

        addressParts.push(
            cityStateZip
        );

    }


    return addressParts
        .join(
            ", "
        )
        .trim();

}

// ========================================
// ROUTE SERVICE DURATION
// ========================================

function getAdminRouteDurationMinutes(visit) {

    const serviceText =
        [
            visit.service_name,
            visit.service_type,
            visit.service_option,
            visit.service_duration
        ]
            .filter(Boolean)
            .join(" ")
            .replace(/[_-]+/g, " ")
            .toLowerCase();

    // Meet & Greets: 15 minutes, no extra buffer.
    if (
        /\bmeet\s*(?:&|and)?\s*greet\b/.test(
            serviceText
        )
    ) {
        return 15;
    }

    // Walking and drop-in durations include
    // the existing 10-minute buffer.
    if (serviceText.includes("60")) {
        return 70;
    }

    if (serviceText.includes("30")) {
        return 40;
    }

    return 25;

}

// ========================================
// ROUTE CLIENT NAME
// ========================================

function getAdminRouteClientName(
    visit
) {


    const client =
        allProfiles.find(
            profile =>
                profile.id ===
                visit.client_id
        );


    return (
        client?.full_name ||
        client?.email ||
        "Client"
    );

}


// ========================================
// ROUTE ADDRESS
// ========================================

function getAdminRouteVisitAddress(
    visit
) {


    const household =
        allHouseholds.find(
            item =>
                item.client_id ===
                visit.client_id
        );


    if (
        !household
    ) {

        return "";

    }


    const addressParts =
        [];


    if (
        household.street_address
    ) {

        addressParts.push(
            household.street_address
        );

    }


    if (
        household.address_line_2
    ) {

        addressParts.push(
            household.address_line_2
        );

    }


    const cityState =
        [
            household.city,
            household.state
        ]
            .filter(
                Boolean
            )
            .join(
                ", "
            );


    const cityStateZip =
        `${cityState}${
            household.zip_code
                ? ` ${household.zip_code}`
                : ""
        }`
            .trim();


    if (
        cityStateZip
    ) {

        addressParts.push(
            cityStateZip
        );

    }


    return addressParts.join(
        ", "
    );

}


// ========================================
// ROUTE PREFERRED WINDOW
// ========================================

function getAdminRoutePreferredWindow(
    visit
) {


    if (
        visit.preferred_time_window
    ) {

        return visit.preferred_time_window;

    }


    const clientName =
        getAdminRouteClientName(
            visit
        )
            .trim()
            .toLowerCase();


    if (
        clientName ===
            "apollo" &&
        visit.time_window ===
            "7:00 AM - 10:00 AM"
    ) {

        return "9:00 AM - 9:30 AM";

    }


    return null;

}


// ========================================
// GET REMAINING ROUTE VISITS
// ========================================

function getAdminRemainingRouteVisits() {

    const today =
        getLocalDateString();

    function normalizeService(value) {

        return String(value || "")
            .trim()
            .toLowerCase()
            .replace(/[_-]+/g, " ")
            .replace(/&/g, " and ")
            .replace(/\s+/g, " ");

    }

    return allVisits
        .filter(visit => {

            const status =
                String(visit.status || "")
                    .trim()
                    .toLowerCase();

            if (
                visit.visit_date !== today ||
                status === "cancelled" ||
                status === "completed" ||
                visit.completed_at
            ) {
                return false;
            }

            // Visits assigned to an employee are on their route, not yours.
            if (
                visit.assigned_to &&
                visit.assigned_to !== currentUser?.id
            ) {
                return false;
            }

            const serviceType =
                normalizeService(
                    visit.service_type
                );

            const serviceName =
                normalizeService(
                    visit.service_name
                );

            const eligibleTypes = [
                "dog walking",
                "drop in",
                "drop in visit",
                "meet greet",
                "meet and greet"
            ];

            const eligibleName =
                /^(dog walking|drop in(?: visit)?|meet(?: and)? greet)(?:\s|$)/
                    .test(serviceName);

            return (
                eligibleTypes.includes(
                    serviceType
                ) ||
                eligibleName
            );

        })
        .sort(
            compareAdminVisits
        );

}


// ========================================
// FORMAT ROUTE DRIVE TIME
// ========================================

function formatAdminRouteDriveTime(
    seconds
) {


    const totalMinutes =
        Math.round(
            Number(
                seconds ||
                0
            ) /
            60
        );


    const hours =
        Math.floor(
            totalMinutes /
            60
        );


    const minutes =
        totalMinutes %
        60;


    if (
        hours ===
        0
    ) {

        return `${minutes} min`;

    }


    if (
        minutes ===
        0
    ) {

        return `${hours} hr`;

    }


    return `${hours} hr ${minutes} min`;

}


// ========================================
// FORMAT ROUTE TIME
// ========================================

function formatAdminRouteScheduledTime(
    isoTime
) {


    if (
        !isoTime
    ) {

        return "";

    }


    const date =
        new Date(
            isoTime
        );


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return "";

    }


    return date.toLocaleTimeString(
        "en-US",
        {
            hour:
                "numeric",

            minute:
                "2-digit",

            timeZone:
                "America/Chicago"
        }
    );

}


// ========================================
// CALCULATE BEST VISIT ROUTE
// ========================================

async function getAdminCurrentRouteOrigin() {
    try {
        const position = await new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Location is unavailable.'));
                return;
            }
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true, maximumAge: 0, timeout: 12000
            });
        });
        const { latitude, longitude, accuracy } = position.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
            accuracy > 250) throw new Error('Location accuracy is too low.');
        return {
            start_address: 'Current location',
            start_location: { latitude, longitude }
        };
    } catch (error) {
        const today = getLocalDateString();
        const lastVisit = allVisits.filter(visit =>
            visit.visit_date === today && isAdminDrivingService(visit) &&
            visit.completed_at && String(visit.status || '').toLowerCase() !== 'cancelled')
            .sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at))[0];
        const address = lastVisit ? getAdminRouteVisitAddress(lastVisit) : getAdminRouteStartAddress();
        if (address && await confirmAdminChoice({
            title: lastVisit ? 'Start from your last visit?' : 'Start from home?',
            context: [lastVisit ? getAdminRouteClientName(lastVisit) : 'Your saved home address', address],
            message: `Your current location isn't available, so the route can start from ${lastVisit ? 'your last completed visit' : 'your saved home address'} instead.`,
            confirmText: 'Start From Here'
        })) {
            return { start_address: address };
        }
        throw new Error('Route not calculated. Allow location access and try again.');
    }
}

function getAdminRemainingRouteSignature() {
    return JSON.stringify(getAdminRemainingRouteVisits().map(visit => [
        String(visit.id), visit.visit_date, visit.time_window,
        visit.checked_in_at, visit.completed_at, visit.status,
        getAdminRouteVisitAddress(visit), getAdminRouteDurationMinutes(visit)
    ]));
}

// options.auto: the automatic morning route (see below). It starts from options.origin without
// asking for your location, and stays quiet if it can't finish (Recalculate is still there).
async function calculateAdminBestVisitRoute(options) {
    const quiet = options?.auto === true;
    let planned = false;
    if (adminBestRouteLoading) return planned;
    const remaining = getAdminRemainingRouteVisits();
    syncAdminSavedRoute();
    if (!remaining.length) {
        renderAdminBestVisitRoute();
        void refreshAdminDriveEstimates(true);
        return planned;
    }
    if (remaining.some(visit => visit.checked_in_at ||
        String(visit.status || '').toLowerCase() === 'checked_in')) {
        if (!quiet) (window.pisNotice || window.alert)('Finish your current visit before recalculating the remaining route.');
        renderAdminBestVisitRoute();
        return planned;
    }
    const routeOwner = currentUser?.id;
    const routeDate = getLocalDateString();
    const signature = getAdminRemainingRouteSignature();
    // The automatic route only minds whether the stops themselves changed: checking in while it is
    // still being worked out (opening the app at the first door) must not throw its estimates away.
    const stopsKey = () => JSON.stringify(getAdminRemainingRouteVisits().map(visit => [
        String(visit.id), visit.visit_date, visit.time_window,
        getAdminRouteVisitAddress(visit), getAdminRouteDurationMinutes(visit)
    ]));
    const stopsAtStart = stopsKey();
    const visitsChanged = () => (quiet ? stopsAtStart !== stopsKey() : signature !== getAdminRemainingRouteSignature());
    adminBestRouteLoading = true;
    renderAdminBestVisitRoute();
    try {
        const routeVisits = remaining.map(visit => {
            const address = getAdminRouteVisitAddress(visit);
            if (!address) throw new Error(`Add an address for ${getAdminRouteClientName(visit)} first.`);
            return {
                id: visit.id, label: getAdminRouteClientName(visit), address,
                visit_date: visit.visit_date, time_window: visit.time_window,
                preferred_time_window: getAdminRoutePreferredWindow(visit),
                duration_minutes: getAdminRouteDurationMinutes(visit)
            };
        });
        const origin = (quiet && options.origin) || await getAdminCurrentRouteOrigin();
        const { data, error } = await supabaseClient.functions.invoke('route-optimizer', {
            body: { ...origin, visits: routeVisits }
        });
        if (error) {
            let message = error.message;
            try {
                const details = await error.context.json();
                message = details.error || message;
            } catch {}
            throw new Error(message || 'Route optimization failed.');
        }
        if (!data?.success) throw new Error(data?.error || 'Route optimization failed.');
        const stops = Array.isArray(data.stops) ? data.stops : [];
        const requested = new Set(routeVisits.map(visit => String(visit.id)));
        const returned = new Set(stops.map(stop => String(stop.id)));
        if (stops.length !== requested.size || returned.size !== requested.size ||
            stops.some(stop => !requested.has(String(stop.id))) ||
            (data.skipped_shipments || []).length) {
            throw new Error('Google did not return every visit exactly once. No incomplete route was accepted.');
        }
        if (currentUser?.id !== routeOwner || getLocalDateString() !== routeDate || visitsChanged()) {
            throw new Error('Your visits changed during calculation. Please recalculate.');
        }

        const legs = stops.map(stop => {
            const seconds = Number(stop.drive_seconds_from_previous);
            const meters = Number(stop.drive_distance_meters_from_previous);
            if (!Number.isFinite(seconds) || seconds < 0 ||
                !Number.isFinite(meters) || meters < 0) {
                throw new Error('Google returned an invalid driving estimate.');
            }
            return {
                visit_id: stop.id, drive_seconds: Math.round(seconds),
                drive_distance_meters: Math.round(meters)
            };
        });
        const saved = await supabaseClient.rpc('save_admin_route_drive_estimates', { p_legs: legs });
        if (saved.error) throw new Error(`Could not save driving estimates: ${saved.error.message}`);
        if (currentUser?.id !== routeOwner || getLocalDateString() !== routeDate || visitsChanged()) {
            throw new Error('Your visits changed while saving the route. Please recalculate.');
        }
        saveAdminDailyRoute({ ...data, calculated_at: Date.now(), visit_signature: getAdminRemainingRouteSignature() });
        syncAdminSavedRoute();
        await refreshAdminDriveEstimates(true);
        planned = true;
    } catch (error) {
        syncAdminSavedRoute();
        console.error(quiet ? 'Automatic route:' : 'Admin route optimization error:', error);
        if (!quiet) (window.pisNotice || window.alert)(error?.message || 'Unable to calculate the route.');
    } finally {
        adminBestRouteLoading = false;
        renderAdminBestVisitRoute();
        renderAdminFinancialSnapshot();
    }
    return planned;
}
// ========================================
// MORNING ROUTE (AUTOMATIC)
// ========================================
// The hourly rate needs a driving estimate for every stop. Rather than wait for Recalculate
// to be tapped, today's route is worked out by itself:
//   - the first time the app is open on a day with stops ahead and no route yet
//   - again if a stop is added that the route doesn't cover (and nobody is checked in)
// It starts from your last finished visit today, or from your home address (More > My Profile).
// It never asks for your location and never shows a pop-up. Owner only; a few tries a day.
const ADMIN_AUTO_ROUTE_MAX_PER_DAY = 6;
const ADMIN_AUTO_ROUTE_RETRY_MS = 5 * 60 * 1000;
let adminAutoRouteTimer = null;
function getAdminAutoRouteOrigin() {
    const today = getLocalDateString();
    const lastVisit = allVisits.filter(visit =>
        visit.visit_date === today && isAdminDrivingService(visit) && visit.completed_at &&
        (!visit.assigned_to || visit.assigned_to === currentUser?.id) &&
        String(visit.status || '').toLowerCase() !== 'cancelled')
        .sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at))[0];
    const address = (lastVisit && getAdminRouteVisitAddress(lastVisit)) || getAdminRouteStartAddress();
    return address ? { start_address: address } : null;
}
// Why the automatic route would (not) run right now: '' means it should.
function getAdminAutoRouteBlocker() {
    if (!currentUser?.id) return 'signed-out';
    if (window.PIS_STAFF_ROLE === 'employee' || document.body.classList.contains('pis-employee')) return 'team';
    const remaining = getAdminRemainingRouteVisits();
    if (!remaining.length) return 'no-stops';
    if (remaining.some(visit => visit.checked_in_at ||
        String(visit.status || '').toLowerCase() === 'checked_in')) return 'checked-in';
    const saved = readAdminSavedRoute();
    const covered = new Set((saved?.stops || []).map(stop => String(stop.id)));
    if (saved && remaining.every(visit => covered.has(String(visit.id)))) return 'planned';
    if (remaining.some(visit => !getAdminRouteVisitAddress(visit))) return 'no-address';
    if (!getAdminAutoRouteOrigin()) return 'no-start';
    return '';
}
async function planAdminRouteAutomatically() {
    if (adminBestRouteLoading || document.hidden || navigator.onLine === false) return false;
    if (getAdminAutoRouteBlocker()) return false;
    // once per set of stops (one more try after a few minutes if it failed), a few a day at most
    const signature = getAdminRemainingRouteSignature();
    let mark = 0;
    for (let i = 0; i < signature.length; i++) mark = (mark * 31 + signature.charCodeAt(i)) | 0;
    const key = `pis-auto-route-v1:${currentUser.id}:${getLocalDateString()}`;
    let memo = { tries: 0, mark: null, markTries: 0, at: 0 };
    try {
        memo = { ...memo, ...(JSON.parse(localStorage.getItem(key) || 'null') || {}) };
        // earlier days' notes are no use any more
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const name = localStorage.key(i);
            if (name && name.startsWith('pis-auto-route-v1:') && name !== key) localStorage.removeItem(name);
        }
    } catch { /* start fresh */ }
    if (memo.tries >= ADMIN_AUTO_ROUTE_MAX_PER_DAY) return false;
    if (memo.mark === mark && (memo.markTries >= 2 || Date.now() - memo.at < ADMIN_AUTO_ROUTE_RETRY_MS)) return false;
    memo = { tries: memo.tries + 1, mark, markTries: memo.mark === mark ? memo.markTries + 1 : 1, at: Date.now() };
    try { localStorage.setItem(key, JSON.stringify(memo)); } catch { /* still try once this session */ }
    return calculateAdminBestVisitRoute({ auto: true, origin: getAdminAutoRouteOrigin() });
}
function scheduleAdminAutoRoute() {
    clearTimeout(adminAutoRouteTimer);
    adminAutoRouteTimer = setTimeout(() => {
        planAdminRouteAutomatically().catch(error => console.error('Automatic route:', error));
    }, 500);
}
// Coming back to the app (a new day, or signal again) is a good moment to check.
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleAdminAutoRoute(); });
window.addEventListener('online', scheduleAdminAutoRoute);

// ========================================
// DECODE GOOGLE ROUTE POLYLINE
// ========================================

function decodeAdminRoutePolyline(
    encoded
) {


    if (
        !encoded
    ) {

        return [];

    }


    const path =
        [];


    let index =
        0;


    let latitude =
        0;


    let longitude =
        0;


    while (
        index <
        encoded.length
    ) {


        let result =
            0;


        let shift =
            0;


        let byte;


        do {

            byte =
                encoded.charCodeAt(
                    index++
                ) -
                63;


            result |=
                (
                    byte &
                    0x1f
                ) <<
                shift;


            shift +=
                5;


        } while (
            byte >=
            0x20
        );


        const latitudeChange =
            (
                result &
                1
            )
                ? ~(
                    result >>
                    1
                )
                : (
                    result >>
                    1
                );


        latitude +=
            latitudeChange;


        result =
            0;


        shift =
            0;


        do {

            byte =
                encoded.charCodeAt(
                    index++
                ) -
                63;


            result |=
                (
                    byte &
                    0x1f
                ) <<
                shift;


            shift +=
                5;


        } while (
            byte >=
            0x20
        );


        const longitudeChange =
            (
                result &
                1
            )
                ? ~(
                    result >>
                    1
                )
                : (
                    result >>
                    1
                );


        longitude +=
            longitudeChange;


        path.push({
            lat:
                latitude /
                1e5,

            lng:
                longitude /
                1e5
        });

    }


    return path;

}


// ========================================
// ROUTE MAP PLACEHOLDER
// ========================================

function renderAdminRouteMapPlaceholder(
    title,
    message
) {


    const mapElement =
        document.getElementById(
            "admin-route-map"
        );


    if (
        !mapElement
    ) {

        return;

    }


    renderAdminOptimizedRouteMap.rendered = null;
    adminBestRouteInfoWindows.forEach(info => info.close());
    adminBestRouteMarkers.forEach(marker => marker.setMap(null));
    adminBestRouteInfoWindows.clear();
    adminBestRouteMarkers.clear();
    adminBestRouteMap = null;

    mapElement.innerHTML =
        `

            <div class="admin-route-map-placeholder">

                <span class="admin-route-map-icon">

                    <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path d="M9 18 3 21V6l6-3 6 3 6-3v15l-6 3-6-3Z"></path>
                        <path d="M9 3v15"></path>
                        <path d="M15 6v15"></path>
                    </svg>

                </span>

                <strong>
                    ${escapeHtml(
                        title
                    )}
                </strong>

                <span>
                    ${escapeHtml(
                        message
                    )}
                </span>

            </div>

        `;

}


// ========================================
// RENDER OPTIMIZED ROUTE MAP
// ========================================

function renderAdminOptimizedRouteMap() {


    const mapElement =
        document.getElementById(
            "admin-route-map"
        );


    if (
        !mapElement
    ) {

        return;

    }


    const mapSignature = JSON.stringify({
        success: adminBestRoutePlan?.success,
        start: adminBestRoutePlan?.start,
        polyline: adminBestRoutePlan?.route_polyline || '',
        stops: (adminBestRoutePlan?.stops || []).map(stop => [
            stop.id, stop.order, stop.latitude, stop.longitude, stop.label,
            stop.scheduled_start, stop.formatted_address || stop.address || ''
        ])
    });
    const previous = renderAdminOptimizedRouteMap.rendered;
    if (previous?.element === mapElement && previous.signature === mapSignature &&
        previous.map === adminBestRouteMap && adminBestRouteMap &&
        previous.child && previous.child === mapElement.firstChild) {
        return; // Same route: keep zoom, pan and the open marker popup.
    }
    renderAdminOptimizedRouteMap.rendered = null;
    adminBestRouteInfoWindows.forEach(info => info.close());
    adminBestRouteMarkers.forEach(marker => marker.setMap(null));

    // ========================================
    // RESET MAP STATE
    // ========================================

    adminBestRouteMap =
        null;


    adminBestRouteMarkers.clear();


    adminBestRouteInfoWindows.clear();


    if (
        !adminBestRoutePlan?.success ||
        !Array.isArray(
            adminBestRoutePlan.stops
        ) ||
        adminBestRoutePlan.stops.length ===
            0
    ) {

        renderAdminRouteMapPlaceholder(
            "Route Map",
            "Your optimized stops will be mapped here."
        );


        return;

    }


    if (
        !window.google ||
        !google.maps
    ) {

        renderAdminRouteMapPlaceholder(
            "Route Map",
            "Google Maps is still loading."
        );


        setTimeout(
            () => {

                if (
                    adminBestRoutePlan?.success
                ) {

                    renderAdminOptimizedRouteMap();

                }

            },
            750
        );


        return;

    }


    const startLatitude =
        Number(
            adminBestRoutePlan
                .start
                ?.latitude
        );


    const startLongitude =
        Number(
            adminBestRoutePlan
                .start
                ?.longitude
        );


    if (
        !Number.isFinite(
            startLatitude
        ) ||
        !Number.isFinite(
            startLongitude
        )
    ) {

        renderAdminRouteMapPlaceholder(
            "Route Map",
            "The route start location could not be mapped."
        );


        return;

    }


    const startPosition = {
        lat:
            startLatitude,

        lng:
            startLongitude
    };


    // ========================================
    // CREATE MAP
    // ========================================

    mapElement.innerHTML =
        "";


    adminBestRouteMap =
        new google.maps.Map(
            mapElement,
            {
                center:
                    startPosition,

                zoom:
                    11,

                mapTypeControl:
                    false,

                streetViewControl:
                    false,

                fullscreenControl:
                    true,

                gestureHandling:
                    "cooperative"
            }
        );


    const bounds =
        new google.maps.LatLngBounds();


    bounds.extend(
        startPosition
    );


    // ========================================
    // DRAW OPTIMIZED ROAD ROUTE
    // ========================================

    const routePath =
        decodeAdminRoutePolyline(
            adminBestRoutePlan
                .route_polyline
        );


    if (
        routePath.length >
        1
    ) {


        const routeLine =
            new google.maps.Polyline({
                path:
                    routePath,

                geodesic:
                    true,

                strokeColor:
                    "#2890df",

                strokeOpacity:
                    0.95,

                strokeWeight:
                    5
            });


        routeLine.setMap(
            adminBestRouteMap
        );


        routePath.forEach(
            point => {

                bounds.extend(
                    point
                );

            }
        );

    }


    // ========================================
    // START MARKER
    // ========================================

    new google.maps.Marker({
        position:
            startPosition,

        map:
            adminBestRouteMap,

        title:
            "Route Start",

        label: {
            text:
                "S",

            color:
                "#ffffff",

            fontWeight:
                "800"
        },

        icon: {
            path:
                google.maps.SymbolPath.CIRCLE,

            scale:
                12,

            fillColor:
                "#183447",

            fillOpacity:
                1,

            strokeColor:
                "#ffffff",

            strokeWeight:
                3
        }
    });


    // ========================================
    // NUMBERED VISIT MARKERS
    // ========================================

    adminBestRoutePlan
        .stops
        .forEach(
            stop => {


                const latitude =
                    Number(
                        stop.latitude
                    );


                const longitude =
                    Number(
                        stop.longitude
                    );


                if (
                    stop.latitude == null || stop.longitude == null ||
                    !Number.isFinite(
                        latitude
                    ) ||
                    !Number.isFinite(
                        longitude
                    )
                ) {

                    return;

                }


                const position = {
                    lat:
                        latitude,

                    lng:
                        longitude
                };


                bounds.extend(
                    position
                );


                const scheduledTime =
                    formatAdminRouteScheduledTime(
                        stop.scheduled_start
                    );


                const marker =
                    new google.maps.Marker({
                        position,

                        map:
                            adminBestRouteMap,

                        title:
                            `${
                                stop.order
                            }. ${
                                stop.label
                            }${
                                scheduledTime
                                    ? ` • ${scheduledTime}`
                                    : ""
                            }`,

                        label: {
                            text:
                                String(
                                    stop.order
                                ),

                            color:
                                "#ffffff",

                            fontWeight:
                                "800"
                        },

                        icon: {
                            path:
                                google.maps.SymbolPath.CIRCLE,

                            scale:
                                13,

                            fillColor:
                                "#ef872c",

                            fillOpacity:
                                1,

                            strokeColor:
                                "#ffffff",

                            strokeWeight:
                                3
                        }
                    });


                const infoWindow =
                    new google.maps.InfoWindow({
                        content:
                            `

                                <div style="min-width:180px;padding:2px 0;">

                                    <strong style="display:block;margin-bottom:4px;">
                                        ${
                                            escapeHtml(
                                                stop.order
                                            )
                                        }. ${
                                            escapeHtml(
                                                stop.label
                                            )
                                        }
                                    </strong>

                                    ${
                                        scheduledTime
                                            ? `
                                                <div style="margin-bottom:3px;">
                                                    ${escapeHtml(
                                                        scheduledTime
                                                    )}
                                                </div>
                                            `
                                            : ""
                                    }

                                    <div style="font-size:12px;line-height:1.4;">
                                        ${escapeHtml(
                                            stop.formatted_address ||
                                            stop.address ||
                                            ""
                                        )}
                                    </div>

                                </div>

                            `
                    });


                // ========================================
                // SAVE MARKER REFERENCES
                // ========================================

                adminBestRouteMarkers.set(
                    Number(
                        stop.id
                    ),
                    marker
                );


                adminBestRouteInfoWindows.set(
                    Number(
                        stop.id
                    ),
                    infoWindow
                );


                // ========================================
                // MAP MARKER CLICK
                // ========================================

                marker.addListener(
                    "click",
                    () => {


                        adminBestRouteInfoWindows
                            .forEach(
                                windowItem => {

                                    windowItem.close();

                                }
                            );


                        infoWindow.open({
                            map:
                                adminBestRouteMap,

                            anchor:
                                marker
                        });

                    }
                );

            }
        );


    // ========================================
    // FIT ENTIRE ROUTE
    // ========================================

    adminBestRouteMap.fitBounds(
        bounds,
        45
    );

    renderAdminOptimizedRouteMap.rendered = {
        element: mapElement, signature: mapSignature,
        map: adminBestRouteMap, child: mapElement.firstChild
    };

}

// ========================================
// RENDER BEST VISIT ROUTE
// ========================================

function renderAdminBestVisitRoute() {


    const stopCountElement =
        document.getElementById(
            "admin-route-stop-count"
        );


    const driveTimeElement =
        document.getElementById(
            "admin-route-drive-time"
        );


    const distanceElement =
        document.getElementById(
            "admin-route-distance"
        );


    const statusElement =
        document.getElementById(
            "admin-route-status"
        );


    const subtitleElement =
        document.getElementById(
            "admin-route-subtitle"
        );


    const stopList =
        document.getElementById(
            "admin-route-stop-list"
        );


    const recalculateButton =
        document.getElementById(
            "admin-route-recalculate-button"
        );


    const startButton =
        document.getElementById(
            "admin-route-start-button"
        );


    if (
        !stopCountElement ||
        !driveTimeElement ||
        !distanceElement ||
        !statusElement ||
        !subtitleElement ||
        !stopList ||
        !recalculateButton ||
        !startButton
    ) {

        return;

    }


    const remainingVisits =
        getAdminRemainingRouteVisits();

    // ========================================
    // ROUTE SUMMARY
    // ========================================

    syncAdminSavedRoute();

    stopCountElement.textContent =
        remainingVisits.length;

    recalculateButton.disabled =
        adminBestRouteLoading ||
        remainingVisits.length === 0;

    startButton.disabled =
        adminBestRouteLoading ||
        remainingVisits.length === 0;

    const leaveByElement =
        document.getElementById(
            "admin-route-leave-by"
        );

    const leaveByNoteElement =
        document.getElementById(
            "admin-route-leave-by-note"
        );

    if (
        leaveByElement &&
        leaveByNoteElement
    ) {
        leaveByElement.textContent = "—";
        leaveByNoteElement.textContent =
            "Calculate route first";

        if (remainingVisits.length === 0) {
            leaveByNoteElement.textContent =
                "Route complete";

        } else if (adminBestRouteLoading) {
            leaveByNoteElement.textContent =
                "Calculating departure…";

        } else if (
            adminBestRoutePlan?.success &&
            Array.isArray(adminBestRoutePlan.stops) &&
            adminBestRoutePlan.stops.length > 0
        ) {
            const departureTime =
                formatAdminRouteScheduledTime(
                    adminBestRoutePlan.vehicle_start_time
                );

            const firstArrivalTime =
                formatAdminRouteScheduledTime(
                    adminBestRoutePlan.stops[0]
                        .scheduled_start
                );

            if (departureTime) {
                leaveByElement.textContent =
                    departureTime;

                leaveByNoteElement.textContent =
                    firstArrivalTime
                        ? `First stop: ${firstArrivalTime}`
                        : "Planned route departure";
            } else {
                leaveByNoteElement.textContent =
                    adminBestRoutePlan.saved_route_progressed
                        ? "Continue saved route"
                        : "Departure unavailable";
            }
        }
    }

    
    // ========================================
    // NO REMAINING VISITS
    // ========================================

    if (
        remainingVisits.length ===
        0
    ) {


        adminBestRoutePlan =
            null;


        driveTimeElement.textContent =
            "—";


        distanceElement.textContent =
            "—";


        statusElement.textContent =
            "Complete";


        subtitleElement.textContent =
            "No remaining visits for today.";


        stopList.innerHTML =
            `

                <div class="admin-route-empty">

                    <strong>
                        Today's route is complete.
                    </strong>

                    <span>
                        There are no remaining scheduled visits for today.
                    </span>

                </div>

            `;


        renderAdminRouteMapPlaceholder(
            "Route Complete",
            "There are no remaining stops to map."
        );


        return;

    }


    // ========================================
    // OPTIMIZER LOADING
    // ========================================

    if (
        adminBestRouteLoading
    ) {


        statusElement.textContent =
            "Optimizing";


        subtitleElement.textContent =
            "Calculating the most efficient route...";


        driveTimeElement.textContent =
            "—";


        distanceElement.textContent =
            "—";


        renderAdminRouteMapPlaceholder(
            "Optimizing Route",
            "Calculating today's best driving route..."
        );


        return;

    }


    // ========================================
    // OPTIMIZED ROUTE
    // ========================================

    if (
        adminBestRoutePlan?.success &&
        Array.isArray(
            adminBestRoutePlan.stops
        ) &&
        adminBestRoutePlan.stops.length >
            0
    ) {


        const optimizedStops =
            adminBestRoutePlan.stops;


        stopCountElement.textContent =
            optimizedStops.length;


        driveTimeElement.textContent =
            adminBestRoutePlan.metrics
                ? formatAdminRouteDriveTime(adminBestRoutePlan.metrics.travel_seconds)
                : "—";


        const miles =
            Number(
                adminBestRoutePlan
                    .metrics
                    ?.distance_miles ||
                0
            );


        distanceElement.textContent =
            adminBestRoutePlan.metrics ? `${miles.toFixed(1)} mi` : "—";


        statusElement.textContent =
            "Saved";


        subtitleElement.textContent =
            adminBestRoutePlan.saved_route_changed
                ? `${optimizedStops.length} stops • Schedule changed; Recalculate for updated estimates`
                : `${optimizedStops.length} remaining stops • Saved order and planned times`;


        stopList.innerHTML =
            optimizedStops
                .map(
                    stop => {


                        const visit =
                            allVisits.find(
                                item =>
                                    Number(
                                        item.id
                                    ) ===
                                    Number(
                                        stop.id
                                    )
                            );


                        const serviceName =
                            visit?.service_name ||
                            visit?.service_type ||
                            "Service";


                        const scheduledTime =
                            formatAdminRouteScheduledTime(
                                stop.scheduled_start
                            );


                        return `

                            <article
                                class="admin-route-stop"
                                data-route-visit-id="${stop.id}"
                            >

                                <span class="admin-route-stop-number">
                                    ${stop.order}
                                </span>

                                <div class="admin-route-stop-copy">

                                    <strong>
                                        ${escapeHtml(
                                            stop.label
                                        )}
                                    </strong>

                                    <span>
                                        ${escapeHtml(
                                            serviceName
                                        )}
                                        •
                                        ${escapeHtml(
                                            stop.address
                                        )}
                                    </span>

                                </div>

                                <span class="admin-route-stop-time">
                                    ${
                                        scheduledTime
                                            ? `Planned ${escapeHtml(scheduledTime)}`
                                            : escapeHtml(
                                                stop.time_window ||
                                                ""
                                            )
                                    }
                                </span>

                            </article>

                        `;

                    }
                )
                .join("");


        renderAdminOptimizedRouteMap();


        return;

    }


    // ========================================
    // SCHEDULE ORDER BEFORE OPTIMIZATION
    // ========================================

    driveTimeElement.textContent =
        "—";


    distanceElement.textContent =
        "—";


    statusElement.textContent =
        "Ready";


    subtitleElement.textContent =
        `${remainingVisits.length} remaining ${
            remainingVisits.length ===
            1
                ? "stop"
                : "stops"
        } • Recalculate to optimize`;


    stopList.innerHTML =
        remainingVisits
            .map(
                (
                    visit,
                    index
                ) => {


                    const clientName =
                        getAdminRouteClientName(
                            visit
                        );


                    const serviceName =
                        visit.service_name ||
                        visit.service_type ||
                        "Service";


                    const timeWindow =
                        visit.time_window ||
                        "Time not set";


                    const address =
                        getAdminRouteVisitAddress(
                            visit
                        ) ||
                        "Address not added";


                    const progress =
                        getVisitProgressInfo(
                            visit
                        );


                    const progressLabel =
                        progress.state ===
                        "checked_in"
                            ? "In Progress"
                            : serviceName;


                    return `

                        <article
                            class="admin-route-stop"
                            data-route-visit-id="${visit.id}"
                        >

                            <span class="admin-route-stop-number">
                                ${index + 1}
                            </span>

                            <div class="admin-route-stop-copy">

                                <strong>
                                    ${escapeHtml(
                                        clientName
                                    )}
                                </strong>

                                <span>
                                    ${escapeHtml(
                                        progressLabel
                                    )}
                                    •
                                    ${escapeHtml(
                                        address
                                    )}
                                </span>

                            </div>

                            <span class="admin-route-stop-time">
                                ${escapeHtml(
                                    timeWindow
                                )}
                            </span>

                        </article>

                    `;

                }
            )
            .join("");


    renderAdminRouteMapPlaceholder(
        "Route Map",
        "Recalculate to map today's optimized route."
    );

}

// ========================================
// ROUTE STOP MAP FOCUS
// Route cards now open their Schedule visit.
// Map markers retain their existing behavior.
// ========================================

const adminRouteStopList =
    document.getElementById("admin-route-stop-list");

function openAdminRouteVisitInSchedule(visitId) {

    const visit =
        allVisits.find(
            item =>
                String(item.id) === String(visitId)
        );

    if (!visit) {

        (window.pisNotice || window.alert)(
            "This visit could not be found. Refresh and try again."
        );

        return;

    }

    const visitDate =
        parseLocalDate(visit.visit_date);

    selectedAdminDate =
        visit.visit_date;

    adminCalendarYear =
        visitDate.getFullYear();

    adminCalendarMonth =
        visitDate.getMonth();

    showAdminAppScreen("schedule");

    requestAnimationFrame(() => {

        const card =
            Array.from(
                document.querySelectorAll(
                    "#admin-day-services [data-schedule-visit-id]"
                )
            ).find(
                element =>
                    element.dataset.scheduleVisitId ===
                    String(visit.id)
            );

        if (!card) return;

        card.tabIndex = -1;

        card.focus({
            preventScroll: true
        });

        card.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        card.animate(
            [
                {
                    outline: "3px solid #f3a333",
                    outlineOffset: "4px"
                },
                {
                    outline: "3px solid transparent",
                    outlineOffset: "4px"
                }
            ],
            {
                duration: 2200
            }
        );

    });

}

function prepareAdminRouteStopLinks() {

    adminRouteStopList
        ?.querySelectorAll("[data-route-visit-id]")
        .forEach(card => {

            card.tabIndex = 0;

            card.setAttribute(
                "role",
                "button"
            );

            const clientName =
                card.querySelector("strong")
                    ?.textContent.trim() ||
                "this visit";

            card.setAttribute(
                "aria-label",
                `Open ${clientName} in Schedule`
            );

            card.style.cursor = "pointer";

        });

}

adminRouteStopList?.addEventListener(
    "click",
    event => {

        const card =
            event.target.closest(
                "[data-route-visit-id]"
            );

        if (!card) return;

        openAdminRouteVisitInSchedule(
            card.dataset.routeVisitId
        );

    }
);

adminRouteStopList?.addEventListener(
    "keydown",
    event => {

        if (
            event.key !== "Enter" &&
            event.key !== " "
        ) {
            return;
        }

        const card =
            event.target.closest(
                "[data-route-visit-id]"
            );

        if (!card) return;

        event.preventDefault();

        openAdminRouteVisitInSchedule(
            card.dataset.routeVisitId
        );

    }
);

if (adminRouteStopList) {

    const adminRouteStopLinkObserver =
        new MutationObserver(
            prepareAdminRouteStopLinks
        );

    adminRouteStopLinkObserver.observe(
        adminRouteStopList,
        {
            childList: true,
            subtree: true
        }
    );

    prepareAdminRouteStopLinks();

}

// ========================================
// RECALCULATE BEST VISIT ROUTE
// ========================================

{
    const drawAdminRouteCard = renderAdminBestVisitRoute;
    renderAdminBestVisitRoute = function () {
        const result = drawAdminRouteCard.apply(this, arguments);
        try {
            const subtitle = document.getElementById('admin-route-subtitle');
            if (subtitle && /Recalculate to optimize\s*$/.test(subtitle.textContent) && getAdminAutoRouteBlocker() === 'no-start') {
                subtitle.textContent = subtitle.textContent.replace(/Recalculate to optimize\s*$/,
                    'Add your home address in More so each morning’s route plans itself');
            }
            scheduleAdminAutoRoute();
        } catch (error) {
            console.error('Automatic route:', error);
        }
        return result;
    };
}
const adminRouteRecalculateButton =
    document.getElementById(
        "admin-route-recalculate-button"
    );


adminRouteRecalculateButton
    ?.addEventListener(
        "click",
        async () => {

            await calculateAdminBestVisitRoute();

        }
    );

// ========================================
// START ROUTE ACTION
// ========================================

const adminRouteStartButton = document.getElementById('admin-route-start-button');

adminRouteStartButton?.addEventListener('click', async () => {
    if (adminBestRouteLoading) return;
    // Open synchronously so a mobile popup blocker does not discard the tab
    // while location and route requests are running.
    const mapTab = window.open('about:blank', '_blank');
    if (mapTab) mapTab.opener = null;
    try {
        syncAdminSavedRoute();
        if (!adminBestRoutePlan?.success) {
            await calculateAdminBestVisitRoute();
        }
        const plan = adminBestRoutePlan;
        if (!plan?.success || !plan.stops?.length) {
            mapTab?.close();
            return;
        }
        const addresses = plan.stops.map(stop => stop.formatted_address || stop.address);
        if (addresses.some(address => !address)) throw new Error('A remaining visit is missing its address.');
        const url = new URL('https://www.google.com/maps/dir/');
        url.searchParams.set('api', '1');
        url.searchParams.set('destination', addresses[addresses.length - 1]);
        url.searchParams.set('travelmode', 'driving');
        url.searchParams.set('dir_action', 'navigate');
        if (addresses.length > 1) url.searchParams.set('waypoints', addresses.slice(0, -1).join('|'));
        if (mapTab) mapTab.location.href = url.toString();
        else window.location.assign(url.toString());
    } catch (error) {
        mapTab?.close();
        (window.pisNotice || window.alert)(error?.message || 'Unable to open navigation.');
    }
});

// ========================================
// CLIENT DIRECTORY
// ========================================

function getAdminClientDirectoryProfiles() {


    return allProfiles
        .filter(
            profile => {


                const role =
                    String(
                        profile.role ||
                        ""
                    )
                        .trim()
                        .toLowerCase();


                return role !==
                    "admin" &&
                    role !==
                    "employee";

            }
        )
        .sort(
            (
                first,
                second
            ) => {


                const firstName =
                    String(
                        first.full_name ||
                        first.email ||
                        ""
                    );


                const secondName =
                    String(
                        second.full_name ||
                        second.email ||
                        ""
                    );


                return firstName.localeCompare(
                    secondName
                );

            }
        );

}


function getAdminClientHousehold(
    clientId
) {


    return allHouseholds.find(
        household =>
            household.client_id ===
            clientId
    ) ||
    null;

}


function getAdminClientPets(
    clientId
) {


    return allPets
        .filter(
            pet =>
                pet.client_id ===
                clientId
        )
        .sort(
            (
                first,
                second
            ) =>
                String(
                    first.name ||
                    ""
                )
                    .localeCompare(
                        String(
                            second.name ||
                            ""
                        )
                    )
        );

}


function getAdminClientAddress(
    clientId
) {


    const household =
        getAdminClientHousehold(
            clientId
        );


    if (
        !household
    ) {

        return "";

    }


    const parts =
        [];


    if (
        household.street_address
    ) {

        parts.push(
            household.street_address
        );

    }


    if (
        household.address_line_2
    ) {

        parts.push(
            household.address_line_2
        );

    }


    const cityState =
        [
            household.city,
            household.state
        ]
            .filter(
                Boolean
            )
            .join(
                ", "
            );


    const cityStateZip =
        `${cityState}${
            household.zip_code
                ? ` ${household.zip_code}`
                : ""
        }`
            .trim();


    if (
        cityStateZip
    ) {

        parts.push(
            cityStateZip
        );

    }


    return parts
        .join(
            ", "
        );

}


function getAdminClientInitials(
    profile
) {


    const name =
        String(
            profile.full_name ||
            profile.email ||
            "Client"
        )
            .trim();


    const words =
        name
            .split(
                /\s+/
            )
            .filter(
                Boolean
            );


    if (
        words.length ===
        0
    ) {

        return "C";

    }


    return words
        .slice(
            0,
            2
        )
        .map(
            word =>
                word.charAt(
                    0
                )
                    .toUpperCase()
        )
        .join(
            ""
        );

}


function getAdminClientVisitStats(
    clientId
) {


    const today =
        getLocalDateString();


    const visits =
        allVisits
            .filter(
                visit =>
                    visit.client_id ===
                    clientId &&
                    String(
                        visit.status ||
                        ""
                    )
                        .trim()
                        .toLowerCase() !==
                        "cancelled"
            )
            .sort(
                (
                    first,
                    second
                ) =>
                    String(
                        first.visit_date ||
                        ""
                    )
                        .localeCompare(
                            String(
                                second.visit_date ||
                                ""
                            )
                        )
            );


    const nextVisit =
        visits.find(
            visit =>
                visit.visit_date >=
                today
        ) ||
        null;


    return {

        total:
            visits.length,

        nextVisit:
            nextVisit

    };

}


function getAdminClientSearchText(
    profile
) {


    const pets =
        getAdminClientPets(
            profile.id
        );


    const address =
        getAdminClientAddress(
            profile.id
        );


    return [
        profile.full_name,
        profile.email,
        profile.phone,
        address,
        ...pets.map(
            pet => pet.name
        ),
        ...pets.map(
            pet => pet.breed
        )
    ]
        .filter(
            Boolean
        )
        .join(
            " "
        )
        .toLowerCase();

}


function formatAdminClientVisitDate(
    visit
) {


    if (
        !visit?.visit_date
    ) {

        return "No upcoming visit";

    }


    const date =
        parseLocalDate(
            visit.visit_date
        );


    return date.toLocaleDateString(
        "en-US",
        {
            month:
                "short",

            day:
                "numeric",

            year:
                date.getFullYear() !==
                new Date().getFullYear()

                    ? "numeric"

                    : undefined
        }
    );

}


// ========================================
// BUILD CLIENT DIRECTORY CARD
// ========================================

async function buildAdminClientDirectoryCard(
    profile
) {


    const pets =
        getAdminClientPets(
            profile.id
        );


    const address =
        getAdminClientAddress(
            profile.id
        );


    const stats =
        getAdminClientVisitStats(
            profile.id
        );


    const petNames =
        pets.length >
        0

            ? pets.map(
                pet =>
                    pet.name ||
                    "Pet"
            )

            : [];


    let profilePhotoUrl =
        null;


    if (
        profile.profile_photo_path
    ) {

        profilePhotoUrl =
            await getAdminProfilePhotoUrl(
                profile.profile_photo_path
            );

    }


    const avatarMarkup =
        profilePhotoUrl

            ? `

                <img
                    src="${escapeHtml(
                        profilePhotoUrl
                    )}"
                    alt="${escapeHtml(
                        profile.full_name ||
                        "Client"
                    )}"
                    class="admin-client-avatar-image"
                    data-admin-client-photo
                >

            `

            : `

                <span class="admin-client-avatar">
                    ${escapeHtml(
                        getAdminClientInitials(
                            profile
                        )
                    )}
                </span>

            `;


    return `

        <article
            class="admin-client-card"
            data-client-id="${escapeHtml(
                String(
                    profile.id
                )
            )}"
        >


            <div class="admin-client-card-top">


                ${avatarMarkup}


                <div class="admin-client-card-identity">

                    <strong>
                        ${escapeHtml(
                            profile.full_name ||
                            profile.email ||
                            "Client"
                        )}
                    </strong>

                    <span>
                        ${escapeHtml(
                            petNames.length >
                            0

                                ? petNames.join(
                                    ", "
                                )

                                : "No pets added"
                        )}
                    </span>

                </div>


            </div>


            <div class="admin-client-card-details">


                <div class="admin-client-card-detail">

                    <span>
                        Contact
                    </span>

                    <strong>
                        ${escapeHtml(
                            profile.phone ||
                            profile.email ||
                            "Not added"
                        )}
                    </strong>

                </div>


                <div class="admin-client-card-detail">

                    <span>
                        Address
                    </span>

                    <strong>
                        ${escapeHtml(
                            address ||
                            "Not added"
                        )}
                    </strong>

                </div>


            </div>


            <div class="admin-client-card-footer">


                <span>
                    ${stats.total}
                    ${
                        stats.total ===
                        1

                            ? "visit"

                            : "visits"
                    }
                </span>


                <span>
                    Next:
                    ${escapeHtml(
                        formatAdminClientVisitDate(
                            stats.nextVisit
                        )
                    )}
                </span>


            </div>


            <button
                type="button"
                class="admin-client-view-button"
                data-client-view="${escapeHtml(
                    String(
                        profile.id
                    )
                )}"
            >
                View Household
            </button>


        </article>

    `;

}


// ========================================
// RENDER CLIENT DIRECTORY
// ========================================

async function renderAdminClientDirectory() {


    const list =
        document.getElementById(
            "admin-client-directory-list"
        );


    const countElement =
        document.getElementById(
            "admin-client-directory-count"
        );


    const searchInput =
        document.getElementById(
            "admin-client-search-input"
        );


    const clearButton =
        document.getElementById(
            "admin-client-search-clear"
        );


    if (
        !list ||
        !countElement ||
        !searchInput ||
        !clearButton
    ) {

        return;

    }


    const clients =
        getAdminClientDirectoryProfiles();


    const query =
        String(
            searchInput.value ||
            ""
        )
            .trim()
            .toLowerCase();


    const filteredClients =
        query

            ? clients.filter(
                profile =>
                    getAdminClientSearchText(
                        profile
                    )
                        .includes(
                            query
                        )
            )

            : clients;


    countElement.textContent =
        `${clients.length} ${
            clients.length ===
            1

                ? "client"

                : "clients"
        }`;


    clearButton.hidden =
        query.length ===
        0;


    if (
        filteredClients.length ===
        0
    ) {


        list.innerHTML =
            `

                <div class="admin-client-directory-empty">

                    <strong>
                        ${
                            query
                                ? "No clients found"
                                : "No clients yet"
                        }
                    </strong>

                    <span>
                        ${
                            query
                                ? "Try a different name, pet, phone number, email, or address."
                                : "Client households will appear here once they have been added."
                        }
                    </span>

                </div>

            `;


        return;

    }


    const renderedClients =
        await Promise.all(
            filteredClients.map(
                buildAdminClientDirectoryCard
            )
        );


    list.innerHTML =
        renderedClients.join(
            ""
        );


    list
        .querySelectorAll(
            "[data-admin-client-photo]"
        )
        .forEach(
            image => {


                image.addEventListener(
                    "error",
                    () => {


                        const profileId =
                            image
                                .closest(
                                    "[data-client-id]"
                                )
                                ?.dataset
                                .clientId;


                        const profile =
                            allProfiles.find(
                                item =>
                                    String(
                                        item.id
                                    ) ===
                                    String(
                                        profileId
                                    )
                            );


                        const fallback =
                            document.createElement(
                                "span"
                            );


                        fallback.className =
                            "admin-client-avatar";


                        fallback.textContent =
                            getAdminClientInitials(
                                profile ||
                                {}
                            );


                        image.replaceWith(
                            fallback
                        );

                    },
                    {
                        once:
                            true
                    }
                );

            }
        );

}


function setupAdminClientDirectory() {


    const searchInput =
        document.getElementById(
            "admin-client-search-input"
        );


    const clearButton =
        document.getElementById(
            "admin-client-search-clear"
        );


    if (
        searchInput &&
        !searchInput.dataset.clientDirectoryBound
    ) {


        searchInput.dataset.clientDirectoryBound =
            "true";


        searchInput.addEventListener(
            "input",
            renderAdminClientDirectory
        );

    }


    if (
        clearButton &&
        !clearButton.dataset.clientDirectoryBound
    ) {


        clearButton.dataset.clientDirectoryBound =
            "true";


        clearButton.addEventListener(
            "click",
            () => {


                searchInput.value =
                    "";


                renderAdminClientDirectory();


                searchInput.focus();

            }
        );

    }


    renderAdminClientDirectory();

}


// ========================================
// CLIENT HOUSEHOLD DETAIL
// ========================================

function getAdminClientVisits(
    clientId
) {


    return allVisits
        .filter(
            visit =>
                visit.client_id ===
                clientId &&
                String(
                    visit.status ||
                    ""
                )
                    .trim()
                    .toLowerCase() !==
                "cancelled"
        )
        .sort(
            (
                first,
                second
            ) => {


                const firstDate =
                    String(
                        first.visit_date ||
                        ""
                    );


                const secondDate =
                    String(
                        second.visit_date ||
                        ""
                    );


                return secondDate.localeCompare(
                    firstDate
                );

            }
        );

}


// ========================================
// BUILD HOUSEHOLD PET CARD
// ========================================

const adminPetPhotoUrlCache =
    new Map();


async function getAdminPetDisplayUrl(
    pet
) {


    const defaultAvatar =
        "./assets/default-pet-avatar.webp";


    if (
        !pet?.photo_path
    ) {

        return defaultAvatar;

    }


    if (
        adminPetPhotoUrlCache.has(
            pet.photo_path
        )
    ) {

        return adminPetPhotoUrlCache.get(
            pet.photo_path
        );

    }


    const {
        data,
        error
    } =
        await supabaseClient
            .storage
            .from(
                "pet-photos"
            )
            .createSignedUrl(
                pet.photo_path,
                3600
            );


    if (
        error ||
        !data?.signedUrl
    ) {

        return defaultAvatar;

    }


    adminPetPhotoUrlCache.set(
        pet.photo_path,
        data.signedUrl
    );


    return data.signedUrl;

}


// ========================================
// FORMAT ADMIN PET BIRTHDAY
// ========================================

function formatAdminClientPetBirthday(
    birthday
) {


    if (
        !birthday
    ) {

        return "Not added";

    }


    const date =
        parseLocalDate(
            birthday
        );


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return "Not added";

    }


    return date.toLocaleDateString(
        "en-US",
        {
            month:
                "long",

            day:
                "numeric",

            year:
                "numeric"
        }
    );

}


// ========================================
// BUILD ADMIN PET PROFILE
// ========================================

async function buildAdminClientPetCard(
    pet
) {


    const petName =
        pet.name ||
        "Pet";


    const breed =
        pet.breed ||
        "Not added";


    const gender =
        pet.gender ||
        "Not added";


    const birthday =
        formatAdminClientPetBirthday(
            pet.birthday
        );


    const feedingNotes =
        pet.feeding_notes ||
        "No feeding notes added.";


    const careNotes =
        pet.care_notes ||
        "No care notes added.";


    const photoUrl =
        await getAdminPetDisplayUrl(
            pet
        );


    return `

        <article class="admin-client-pet-card">


            <div class="admin-client-pet-header">


                <img
                    src="${escapeHtml(
                        photoUrl
                    )}"
                    alt="${escapeHtml(
                        petName
                    )}"
                    class="admin-client-pet-photo"
                    data-admin-pet-photo
                >


                <div class="admin-client-pet-copy">

                    <strong>
                        ${escapeHtml(
                            petName
                        )}
                    </strong>

                    <span>
                        ${escapeHtml(
                            breed
                        )}
                        ·
                        ${escapeHtml(
                            gender
                        )}
                    </span>

                </div>


            </div>


            <div class="admin-client-pet-details">


                <div class="admin-client-pet-detail">

                    <span>
                        Birthday
                    </span>

                    <strong>
                        ${escapeHtml(
                            birthday
                        )}
                    </strong>

                </div>


                <div class="admin-client-pet-detail admin-client-pet-detail-wide">

                    <span>
                        Feeding Notes
                    </span>

                    <p>
                        ${escapeHtml(
                            feedingNotes
                        )}
                    </p>

                </div>


                <div class="admin-client-pet-detail admin-client-pet-detail-wide">

                    <span>
                        Care Notes
                    </span>

                    <p>
                        ${escapeHtml(
                            careNotes
                        )}
                    </p>

                </div>


            </div>


        </article>

    `;

}

// ========================================
// BUILD HOUSEHOLD VISIT ITEM
// ========================================

function buildAdminClientVisitItem(
    visit
) {


    const serviceName =
        visit.service_name ||
        visit.service_type ||
        "Service";


    const status =
        String(
            visit.status ||
            "scheduled"
        )
            .trim()
            .toLowerCase();


    const statusLabel =
        status ===
        "completed"

            ? "Completed"

            : status ===
                "checked_in"

                ? "In Progress"

                : "Scheduled";


    const statusClass =
        status ===
        "completed"

            ? "admin-client-activity-completed"

            : status ===
                "checked_in"

                ? "admin-client-activity-live"

                : "";


    const price =
        Number(
            visit.price ||
            0
        );


    return `

        <article class="admin-client-activity-item ${statusClass}">


            <div class="admin-client-activity-main">


                <div>

                    <strong>
                        ${escapeHtml(
                            serviceName
                        )}
                    </strong>

                    <span>

                        ${escapeHtml(
                            formatAdminClientVisitDate(
                                visit
                            )
                        )}

                        ${
                            visit.time_window

                                ? ` • ${escapeHtml(
                                    visit.time_window
                                )}`

                                : ""
                        }

                    </span>

                </div>


                <span class="admin-client-activity-status">
                    ${escapeHtml(
                        statusLabel
                    )}
                </span>


            </div>


            <div class="admin-client-activity-meta">

                <span>
                    ${escapeHtml(
                        visit.notes ||
                        "Client service"
                    )}
                </span>

                <strong>
                    $${Math.round(
                        price
                    )}
                </strong>

            </div>


        </article>

    `;

}

// ========================================
// OPEN CLIENT HOUSEHOLD
// ========================================

async function openAdminClientHousehold(
    clientId
) {


    const profile =
        allProfiles.find(
            item =>
                String(
                    item.id
                ) ===
                String(
                    clientId
                )
        );


    if (
        !profile
    ) {

        return;

    }


    const household =
        getAdminClientHousehold(
            clientId
        );


    const propertyAccess =
        allPropertyAccess.find(
            item =>
                String(
                    item.client_id
                ) ===
                String(
                    clientId
                )
        ) ||
        null;


    const pets =
        getAdminClientPets(
            clientId
        );


    const visits =
        getAdminClientVisits(
            clientId
        );


    const address =
        getAdminClientAddress(
            clientId
        );


    const detail =
        document.getElementById(
            "admin-client-household-detail"
        );


    if (
        !detail
    ) {

        return;

    }


    // ========================================
    // OPEN MODAL
    // ========================================

    detail.hidden =
        false;


    detail.setAttribute(
        "aria-hidden",
        "false"
    );


    document.body.classList.add(
        "admin-client-household-modal-open"
    );


    // ========================================
    // CLIENT IDENTITY
    // ========================================

    const avatar =
        document.getElementById(
            "admin-client-household-avatar"
        );


    if (
        avatar
    ) {

        avatar.textContent =
            getAdminClientInitials(
                profile
            );

    }


    document.getElementById(
        "admin-client-household-name"
    ).textContent =
        profile.full_name ||
        profile.email ||
        "Client";


    document.getElementById(
        "admin-client-household-pets-summary"
    ).textContent =
        pets.length >
        0

            ? `${pets.length} ${
                pets.length ===
                1

                    ? "pet"

                    : "pets"
            } in this household`

            : "No pets added";


    // ========================================
    // CLIENT OVERVIEW
    // ========================================

    document.getElementById(
        "admin-client-household-phone"
    ).textContent =
        profile.phone ||
        "Not added";


    document.getElementById(
        "admin-client-household-email"
    ).textContent =
        profile.email ||
        "Not added";


    document.getElementById(
        "admin-client-household-address"
    ).textContent =
        address ||
        "Not added";


    document.getElementById(
        "admin-client-household-visits"
    ).textContent =
        `${visits.length} ${
            visits.length ===
            1

                ? "visit"

                : "visits"
        }`;


    // ========================================
    // HOUSEHOLD DETAILS
    // ========================================

    const preferredContact =
        household
            ?.preferred_contact_method ||
        "Not added";


    const emergencyParts =
        [
            household
                ?.emergency_contact_name,

            household
                ?.emergency_contact_phone
        ]
            .filter(
                Boolean
            );


    document.getElementById(
        "admin-client-household-preferred-contact"
    ).textContent =
        preferredContact;


    document.getElementById(
        "admin-client-household-emergency-contact"
    ).textContent =
        emergencyParts.length >
        0

            ? emergencyParts.join(
                " · "
            )

            : "Not added";


    document.getElementById(
        "admin-client-household-home-notes"
    ).textContent =
        household
            ?.home_notes ||
        "No home notes added.";


    // ========================================
    // PROPERTY ACCESS
    // ========================================

    document.getElementById(
        "admin-client-household-gate-code"
    ).textContent =
        propertyAccess
            ?.gate_code ||
        "Not added";


    document.getElementById(
        "admin-client-household-door-code"
    ).textContent =
        propertyAccess
            ?.door_code ||
        "Not added";


    document.getElementById(
        "admin-client-household-key-instructions"
    ).textContent =
        propertyAccess
            ?.key_instructions ||
        "Not added";


    document.getElementById(
        "admin-client-household-alarm-instructions"
    ).textContent =
        propertyAccess
            ?.alarm_instructions ||
        "Not added";


    document.getElementById(
        "admin-client-household-parking-instructions"
    ).textContent =
        propertyAccess
            ?.parking_instructions ||
        "Not added";


    document.getElementById(
        "admin-client-household-other-access-notes"
    ).textContent =
        propertyAccess
            ?.other_access_notes ||
        "Not added";


    // ========================================
    // PRICING TIER
    // ========================================

    const rawPricingTier =
        String(
            profile.pricing_tier ||
            "standard"
        )
            .trim()
            .toLowerCase();


    const pricingTier =
        [
            "standard",
            "grandfathered",
            "preferred"
        ].includes(
            rawPricingTier
        )

            ? rawPricingTier

            : "standard";


    const pricingTierDisplay =
        document.getElementById(
            "admin-client-household-pricing-tier"
        );


    const pricingTierSelect =
        document.getElementById(
            "admin-client-pricing-tier-select"
        );


    const pricingTierEditor =
        document.getElementById(
            "admin-client-pricing-tier-editor"
        );


    const pricingTierDisplayWrap =
        document.querySelector(
            ".admin-client-pricing-tier-display"
        );


    if (
        pricingTierDisplay
    ) {

        pricingTierDisplay.textContent =
            getAdminClientPricingTierLabel(
                pricingTier
            );

    }


    if (
        pricingTierSelect
    ) {

        pricingTierSelect.value =
            pricingTier;

        pricingTierSelect.dataset.clientId =
            String(
                clientId
            );

    }


    if (
        pricingTierEditor
    ) {

        pricingTierEditor.hidden =
            true;

    }


    if (
        pricingTierDisplayWrap
    ) {

        pricingTierDisplayWrap.hidden =
            false;

    }


    // ========================================
    // LEGACY DISCOUNT
    // ========================================

    renderAdminClientLegacyDiscount(profile);

    // ========================================
    // BOOKING MINIMUM
    // ========================================

    void loadAdminClientMinimumWaiver(profile.id);

    // ========================================
    // ACCOUNT CREDIT
    // ========================================

    const creditDisplay =
        document.getElementById(
            "admin-client-household-credit"
        );


    const creditStatus =
        document.getElementById(
            "admin-client-credit-status"
        );


    const creditAddButton =
        document.getElementById(
            "admin-client-credit-add"
        );


    if (
        creditAddButton
    ) {

        creditAddButton.dataset.clientId =
            String(
                clientId
            );

    }


    if (
        creditDisplay
    ) {

        creditDisplay.textContent =
            "Loading...";

    }


    if (
        creditStatus
    ) {

        creditStatus.textContent =
            "Loading account credit...";

    }


    try {

        const {
            data:
                creditBalance,

            error:
                creditBalanceError
        } =
            await supabaseClient
                .rpc(
                    "get_admin_client_credit_balance",
                    {
                        p_client_id:
                            clientId
                    }
                );


        if (
            creditBalanceError
        ) {

            throw creditBalanceError;

        }


        const balance =
            Number(
                creditBalance ||
                0
            );


        if (
            creditDisplay
        ) {

            creditDisplay.textContent =
                balance.toLocaleString(
                    "en-US",
                    {
                        style:
                            "currency",

                        currency:
                            "USD"
                    }
                );

        }


        if (
            creditStatus
        ) {

            creditStatus.textContent =
                "Available balance";

        }

    }
    catch (
        error
    ) {

        console.error(
            "Unable to load client account credit:",
            error
        );


        if (
            creditDisplay
        ) {

            creditDisplay.textContent =
                "$0.00";

        }


        if (
            creditStatus
        ) {

            creditStatus.textContent =
                "Unable to load balance";

        }

    }


    // ========================================
    // HOUSEHOLD PETS
    // ========================================

    const petsContainer =
        document.getElementById(
            "admin-client-household-pets"
        );


    if (
        petsContainer
    ) {


        if (
            pets.length >
            0
        ) {


            const renderedPets =
                await Promise.all(
                    pets.map(
                        buildAdminClientPetCard
                    )
                );


            petsContainer.innerHTML =
                renderedPets.join(
                    ""
                );


            petsContainer
                .querySelectorAll(
                    "[data-admin-pet-photo]"
                )
                .forEach(
                    image => {


                        image.addEventListener(
                            "error",
                            () => {


                                image.src =
                                    "./assets/default-pet-avatar.webp";

                            },
                            {
                                once:
                                    true
                            }
                        );

                    }
                );


        } else {


            petsContainer.innerHTML =
                `

                    <div class="admin-client-household-empty">

                        <strong>
                            No pets added
                        </strong>

                        <span>
                            This household does not have any pet profiles yet.
                        </span>

                    </div>

                `;

        }

    }


    // ========================================
    // SERVICE ACTIVITY
    // ========================================

    const activityContainer =
        document.getElementById(
            "admin-client-household-activity"
        );


    if (
        activityContainer
    ) {


        if (
            visits.length >
            0
        ) {


            const recentVisits =
                visits.slice(
                    0,
                    4
                );


            activityContainer.innerHTML =
                `

                    ${recentVisits
                        .map(
                            buildAdminClientVisitItem
                        )
                        .join(
                            ""
                        )}

                    ${
                        visits.length >
                        4

                            ? `

                                <button
                                    type="button"
                                    class="admin-client-view-history-button"
                                    data-client-history="${escapeHtml(
                                        String(
                                            clientId
                                        )
                                    )}"
                                >
                                    View all ${visits.length} visits
                                </button>

                            `

                            : ""
                    }

                `;


        } else {


            activityContainer.innerHTML =
                `

                    <div class="admin-client-household-empty">

                        <strong>
                            No service history
                        </strong>

                        <span>
                            Visits for this household will appear here.
                        </span>

                    </div>

                `;

        }

    }


    // ========================================
    // RESET MODAL SCROLL POSITION
    // ========================================

    const modalBody =
        detail.querySelector(
            ".admin-client-household-modal-body"
        );


    if (
        modalBody
    ) {

        modalBody.scrollTop =
            0;

    }


    // ========================================
    // FOCUS CLOSE BUTTON
    // ========================================

    window.setTimeout(
        () => {

            document
                .getElementById(
                    "admin-client-household-back"
                )
                ?.focus();

        },
        0
    );

}


// ========================================
// CLOSE CLIENT HOUSEHOLD
// ========================================

function closeAdminClientHousehold() {


    const detail =
        document.getElementById(
            "admin-client-household-detail"
        );


    if (
        detail
    ) {

        detail.hidden =
            true;


        detail.setAttribute(
            "aria-hidden",
            "true"
        );

    }


    document.body.classList.remove(
        "admin-client-household-modal-open"
    );

}

// ========================================
// CLIENT SERVICE HISTORY
// ========================================

function renderAdminClientVisitHistory(
    clientId,
    showAll = false
) {


    const activityContainer =
        document.getElementById(
            "admin-client-household-activity"
        );


    if (
        !activityContainer
    ) {

        return;

    }


    const visits =
        getAdminClientVisits(
            clientId
        );


    if (
        visits.length ===
        0
    ) {


        activityContainer.innerHTML =
            `

                <div class="admin-client-household-empty">

                    <strong>
                        No service history
                    </strong>

                    <span>
                        Visits for this household will appear here.
                    </span>

                </div>

            `;


        return;

    }


    const visibleVisits =
        showAll

            ? visits

            : visits.slice(
                0,
                4
            );


    activityContainer.innerHTML =
        `

            ${visibleVisits
                .map(
                    buildAdminClientVisitItem
                )
                .join(
                    ""
                )}

            ${
                visits.length >
                4

                    ? `

                        <button
                            type="button"
                            class="admin-client-view-history-button"
                            ${
                                showAll

                                    ? `data-client-history-collapse="${escapeHtml(
                                        String(
                                            clientId
                                        )
                                    )}"`

                                    : `data-client-history="${escapeHtml(
                                        String(
                                            clientId
                                        )
                                    )}"`
                            }
                        >
                            ${
                                showAll

                                    ? "Show recent visits"

                                    : `View all ${visits.length} visits`
                            }
                        </button>

                    `

                    : ""
            }

        `;

}

// ========================================
// CLIENT LEGACY DISCOUNT
// ========================================

const adminLegacyDiscountSaves = new Set();

function renderAdminClientLegacyDiscount(profile) {
    const button = document.getElementById("admin-client-legacy-discount-toggle");
    const status = document.getElementById("admin-client-legacy-discount-status");
    if (!button || !status || !profile) return;

    const clientId = String(profile.id);
    const active = profile.legacy_discount_active === true;
    const percent = active ? Number(profile.legacy_discount_percent) : 12;
    const busy = adminLegacyDiscountSaves.has(clientId);
    button.dataset.clientId = clientId;
    button.setAttribute("aria-checked", String(active));
    button.disabled = busy || !navigator.onLine;
    button.textContent = busy ? "Saving…" : active ? "On" : "Off";
    status.textContent = !navigator.onLine
        ? "Reconnect to change the discount."
        : `${percent}% off with 5+ qualifying days per week. Applies to new bookings.`;
}

document.addEventListener("click", async event => {
    const button = event.target.closest?.("#admin-client-legacy-discount-toggle");
    if (!button || button.disabled) return;
    const clientId = button.dataset.clientId;
    const profile = allProfiles.find(item => String(item.id) === clientId);
    if (!profile || adminLegacyDiscountSaves.has(clientId)) return;

    const active = profile.legacy_discount_active !== true;
    adminLegacyDiscountSaves.add(clientId);
    renderAdminClientLegacyDiscount(profile);
    let saveError = null;
    try {
        const { error } = await supabaseClient.rpc(
            "update_admin_client_legacy_discount",
            { p_client_id: clientId, p_active: active, p_discount_percent: 24 }
        );
        if (error) throw error;
        // A realtime refresh may have replaced the profile object while saving.
        const latest = allProfiles.find(item => String(item.id) === clientId);
        if (latest) {
            latest.legacy_discount_active = active;
            latest.legacy_discount_percent = 24;
        }
        profile.legacy_discount_active = active;
        profile.legacy_discount_percent = 24;
    } catch (error) {
        console.error("Unable to save legacy discount:", error);
        saveError = error?.message || "Unable to save. Please try again.";
    } finally {
        adminLegacyDiscountSaves.delete(clientId);
        // Do not overwrite a different household opened during this request.
        if (button.dataset.clientId === clientId) {
            const latest = allProfiles.find(item => String(item.id) === clientId);
            renderAdminClientLegacyDiscount(latest || profile);
            if (saveError) {
                document.getElementById("admin-client-legacy-discount-status").textContent = saveError;
            }
        }
    }
});


// ========================================
// CLIENT PRICING TIER LABEL
// ========================================

function getAdminClientPricingTierLabel(
    pricingTier
) {


    if (
        pricingTier ===
        "grandfathered"
    ) {

        return "Legacy";

    }


    if (
        pricingTier ===
        "preferred"
    ) {

        return "Preferred";

    }


    return "Standard";

}

// ========================================
// NORMALIZE CLIENT PRICING TIER
// ========================================

function normalizeAdminClientPricingTier(
    pricingTier
) {


    const normalized =
        String(
            pricingTier ||
            ""
        )
            .trim()
            .toLowerCase();


    if (
        normalized ===
            "grandfathered" ||
        normalized ===
            "preferred"
    ) {

        return normalized;

    }


    return "standard";

}


// ========================================
// SAVE CLIENT PRICING TIER
// ========================================

async function saveAdminClientPricingTier(
    clientId,
    pricingTier
) {


    const normalizedPricingTier =
        normalizeAdminClientPricingTier(
            pricingTier
        );


    const {
        error
    } =
        await supabaseClient
            .rpc(
                "update_admin_client_pricing_tier",
                {
                    p_client_id:
                        clientId,

                    p_pricing_tier:
                        normalizedPricingTier
                }
            );


    if (
        error
    ) {

        throw error;

    }


    const profile =
        allProfiles.find(
            item =>
                String(
                    item.id
                ) ===
                String(
                    clientId
                )
        );


    if (
        profile
    ) {

        profile.pricing_tier =
            normalizedPricingTier;

    }

}


// ========================================
// CLOSE ADMIN CLIENT CREDIT MODAL
// ========================================

function closeAdminClientCreditModal() {


    document
        .getElementById(
            "admin-client-credit-modal"
        )
        ?.remove();


    document.body.classList.remove(
        "admin-client-credit-modal-open"
    );

}

// ========================================
// OPEN ADMIN CLIENT CREDIT MODAL
// ========================================

function openAdminClientCreditModal(
    clientId
) {


    if (
        !clientId
    ) {

        return;

    }


    closeAdminClientCreditModal();


    const profile =
        allProfiles.find(
            item =>
                String(
                    item.id
                ) ===
                String(
                    clientId
                )
        );


    const clientName =
        profile?.full_name ||
        profile?.email ||
        "Client";


    const currentBalance =
        document
            .getElementById(
                "admin-client-household-credit"
            )
            ?.textContent
            ?.trim() ||
        "$0.00";


    // ========================================
    // CREATE MODAL
    // ========================================

    const modal =
        document.createElement(
            "div"
        );


    modal.id =
        "admin-client-credit-modal";


    modal.className =
        "admin-client-credit-modal-backdrop";


    modal.innerHTML =
        `

            <div
                class="admin-client-credit-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="admin-client-credit-modal-title"
            >


                <!-- ========================================
                     MODAL HEADER
                     ======================================== -->

                <div class="admin-client-credit-modal-header">


                    <div>

                        <span class="admin-screen-eyebrow">
                            ACCOUNT CREDIT
                        </span>

                        <h2 id="admin-client-credit-modal-title">
                            Add Credit
                        </h2>

                        <p>
                            ${escapeHtml(
                                clientName
                            )}
                            currently has
                            <strong>
                                ${escapeHtml(
                                    currentBalance
                                )}
                            </strong>
                            available.
                        </p>

                    </div>


                    <button
                        type="button"
                        class="admin-client-credit-modal-close"
                        aria-label="Close account credit"
                    >
                        ×
                    </button>


                </div>


                <!-- ========================================
                     CREDIT FORM
                     ======================================== -->

                <div class="admin-client-credit-modal-body">


                    <label
                        class="admin-client-credit-field"
                        for="admin-client-credit-amount"
                    >

                        <span>
                            Credit Amount
                        </span>


                        <div class="admin-client-credit-amount-wrap">

                            <span>
                                $
                            </span>

                            <input
                                type="number"
                                id="admin-client-credit-amount"
                                min="0.01"
                                step="0.01"
                                inputmode="decimal"
                                placeholder="0.00"
                                autocomplete="off"
                            >

                        </div>

                    </label>


                    <label
                        class="admin-client-credit-field"
                        for="admin-client-credit-description"
                    >

                        <span>
                            Description
                        </span>

                        <input
                            type="text"
                            id="admin-client-credit-description"
                            maxlength="150"
                            placeholder="Example: Courtesy credit"
                            autocomplete="off"
                        >

                    </label>


                    <p
                        id="admin-client-credit-message"
                        class="admin-client-credit-message"
                        aria-live="polite"
                    ></p>


                </div>


                <!-- ========================================
                     MODAL ACTIONS
                     ======================================== -->

                <div class="admin-client-credit-modal-actions">


                    <button
                        type="button"
                        class="secondary-button"
                        id="admin-client-credit-cancel"
                    >
                        Cancel
                    </button>


                    <button
                        type="button"
                        class="primary-button"
                        id="admin-client-credit-save"
                    >
                        Add Credit
                    </button>


                </div>


            </div>

        `;


    document.body.appendChild(
        modal
    );


    document.body.classList.add(
        "admin-client-credit-modal-open"
    );


    // ========================================
    // MODAL ELEMENTS
    // ========================================

    const amountInput =
        document.getElementById(
            "admin-client-credit-amount"
        );


    const descriptionInput =
        document.getElementById(
            "admin-client-credit-description"
        );


    const saveButton =
        document.getElementById(
            "admin-client-credit-save"
        );


    const cancelButton =
        document.getElementById(
            "admin-client-credit-cancel"
        );


    const closeButton =
        modal.querySelector(
            ".admin-client-credit-modal-close"
        );


    const message =
        document.getElementById(
            "admin-client-credit-message"
        );


    // ========================================
    // CLOSE ACTIONS
    // ========================================

    closeButton?.addEventListener(
        "click",
        closeAdminClientCreditModal
    );


    cancelButton?.addEventListener(
        "click",
        closeAdminClientCreditModal
    );


    modal.addEventListener(
        "click",
        event => {


            if (
                event.target ===
                modal
            ) {

                closeAdminClientCreditModal();

            }

        }
    );


    // ========================================
    // SAVE CREDIT
    // ========================================

    saveButton?.addEventListener(
        "click",
        async () => {


            const amount =
                Number(
                    amountInput?.value ||
                    0
                );


            const description =
                String(
                    descriptionInput?.value ||
                    ""
                )
                    .trim();


            // ========================================
            // VALIDATE AMOUNT
            // ========================================

            if (
                !Number.isFinite(
                    amount
                ) ||
                amount <=
                    0
            ) {


                if (
                    message
                ) {

                    message.textContent = "Enter a credit amount greater than $0.00.";
            }
            if (window.PisFormErrors && amountInput) window.PisFormErrors.fromPageMessage(amountInput);
            else amountInput?.focus();

                return;

            }


            // ========================================
            // VALIDATE DESCRIPTION
            // ========================================

            if (
                !description
            ) {


                if (
                    message
                ) {

                    message.textContent = "Enter a description for this credit.";
            }
            if (window.PisFormErrors && descriptionInput) window.PisFormErrors.fromPageMessage(descriptionInput);
            else descriptionInput?.focus();

                return;

            }


            // ========================================
            // SAVING STATE
            // ========================================

            saveButton.disabled =
                true;


            if (
                cancelButton
            ) {

                cancelButton.disabled =
                    true;

            }


            saveButton.textContent =
                "Adding...";


            if (
                message
            ) {

                message.textContent =
                    "Adding account credit...";

            }


            try {


                // ========================================
                // ADD CREDIT
                // ========================================

                const {
                    data:
                        newBalance,
                    error:
                        creditError
                } =
                    await supabaseClient
                        .rpc(
                            "add_manual_client_credit",
                            {

                                p_client_id:
                                    clientId,

                                p_amount:
                                    amount,

                                p_description:
                                    description

                            }
                        );


                if (
                    creditError
                ) {

                    throw creditError;

                }


                const balance =
                    Number(
                        newBalance ||
                        0
                    );


                // ========================================
                // UPDATE HOUSEHOLD DISPLAY
                // ========================================

                const creditDisplay =
                    document.getElementById(
                        "admin-client-household-credit"
                    );


                const creditStatus =
                    document.getElementById(
                        "admin-client-credit-status"
                    );


                if (
                    creditDisplay
                ) {

                    creditDisplay.textContent =
                        balance.toLocaleString(
                            "en-US",
                            {

                                style:
                                    "currency",

                                currency:
                                    "USD"

                            }
                        );

                }


                if (
                    creditStatus
                ) {

                    creditStatus.textContent =
                        "Available balance";

                }


                closeAdminClientCreditModal();


            }
            catch (
                error
            ) {


                console.error(
                    "Unable to add client account credit:",
                    error
                );


                if (
                    message
                ) {

                    message.textContent =
                        error?.message ||
                        "Unable to add account credit.";

                }


                saveButton.disabled =
                    false;


                if (
                    cancelButton
                ) {

                    cancelButton.disabled =
                        false;

                }


                saveButton.textContent =
                    "Add Credit";

            }

        }
    );


    // ========================================
    // FOCUS AMOUNT
    // ========================================

    window.setTimeout(
        () => {

            amountInput?.focus();

        },
        50
    );

}


// ========================================
// CLIENT HOUSEHOLD ACTIONS
// ========================================

document.addEventListener(
    "click",
    async event => {


        // ========================================
        // CLOSE HOUSEHOLD MODAL ON BACKDROP
        // ========================================

        if (
            event.target?.id ===
            "admin-client-household-detail"
        ) {

            closeAdminClientHousehold();

            return;

        }

        // ========================================
        // ADD ACCOUNT CREDIT
        // ========================================

        const addCreditButton =
            event.target.closest(
                "#admin-client-credit-add"
            );


        if (
            addCreditButton
        ) {


            const clientId =
                addCreditButton.dataset
                    .clientId;


            if (
                !clientId
            ) {

                return;

            }


            openAdminClientCreditModal(
                clientId
            );


            return;

        }

        // ========================================
        // VIEW HOUSEHOLD
        // ========================================

        const viewButton =
            event.target.closest(
                "[data-client-view]"
            );


        if (
            viewButton
        ) {


            openAdminClientHousehold(
                viewButton.dataset.clientView
            );


            return;

        }


        // ========================================
        // VIEW FULL SERVICE HISTORY
        // ========================================

        const historyButton =
            event.target.closest(
                "[data-client-history]"
            );


        if (
            historyButton
        ) {


            renderAdminClientVisitHistory(
                historyButton.dataset.clientHistory,
                true
            );


            return;

        }


        // ========================================
        // COLLAPSE SERVICE HISTORY
        // ========================================

        const collapseHistoryButton =
            event.target.closest(
                "[data-client-history-collapse]"
            );


        if (
            collapseHistoryButton
        ) {


            renderAdminClientVisitHistory(
                collapseHistoryButton.dataset.clientHistoryCollapse,
                false
            );


            document
                .querySelector(
                    ".admin-client-household-section:last-of-type"
                )
                ?.scrollIntoView({
                    behavior:
                        "smooth",

                    block:
                        "start"
                });


            return;

        }


        // ========================================
        // EDIT PRICING TIER
        // ========================================

        const pricingTierEditButton =
            event.target.closest(
                "#admin-client-pricing-tier-edit"
            );


        if (
            pricingTierEditButton
        ) {


            const card =
                pricingTierEditButton.closest(
                    ".admin-client-pricing-tier-card"
                );


            const display =
                card?.querySelector(
                    ".admin-client-pricing-tier-display"
                );


            const editor =
                card?.querySelector(
                    ".admin-client-pricing-tier-editor"
                );


            if (
                display
            ) {

                display.hidden =
                    true;

            }


            if (
                editor
            ) {

                editor.hidden =
                    false;

            }


            return;

        }


        // ========================================
        // CANCEL PRICING TIER EDIT
        // ========================================

        const pricingTierCancelButton =
            event.target.closest(
                "#admin-client-pricing-tier-cancel"
            );


        if (
            pricingTierCancelButton
        ) {


            const select =
                document.getElementById(
                    "admin-client-pricing-tier-select"
                );


            const clientId =
                select?.dataset
                    .clientId;


            const profile =
                allProfiles.find(
                    item =>
                        String(
                            item.id
                        ) ===
                        String(
                            clientId
                        )
                );


            if (
                select
            ) {

                select.value =
                    normalizeAdminClientPricingTier(
                        profile?.pricing_tier
                    );

            }


            const card =
                pricingTierCancelButton.closest(
                    ".admin-client-pricing-tier-card"
                );


            const display =
                card?.querySelector(
                    ".admin-client-pricing-tier-display"
                );


            const editor =
                card?.querySelector(
                    ".admin-client-pricing-tier-editor"
                );


            if (
                editor
            ) {

                editor.hidden =
                    true;

            }


            if (
                display
            ) {

                display.hidden =
                    false;

            }


            return;

        }


        // ========================================
        // SAVE PRICING TIER
        // ========================================

        const pricingTierSaveButton =
            event.target.closest(
                "#admin-client-pricing-tier-save"
            );


        if (
            pricingTierSaveButton
        ) {


            const select =
                document.getElementById(
                    "admin-client-pricing-tier-select"
                );


            const clientId =
                select?.dataset
                    .clientId;


            const pricingTier =
                normalizeAdminClientPricingTier(
                    select?.value
                );


            if (
                !clientId
            ) {

                return;

            }


            const cancelButton =
                document.getElementById(
                    "admin-client-pricing-tier-cancel"
                );


            const originalSaveText =
                pricingTierSaveButton
                    .textContent;


            pricingTierSaveButton.disabled =
                true;


            if (
                cancelButton
            ) {

                cancelButton.disabled =
                    true;

            }


            pricingTierSaveButton.textContent =
                "Saving...";


            try {


                await saveAdminClientPricingTier(
                    clientId,
                    pricingTier
                );


                const displayValue =
                    document.getElementById(
                        "admin-client-household-pricing-tier"
                    );


                if (
                    displayValue
                ) {

                    displayValue.textContent =
                        getAdminClientPricingTierLabel(
                            pricingTier
                        );

                }


                const card =
                    pricingTierSaveButton.closest(
                        ".admin-client-pricing-tier-card"
                    );


                const display =
                    card?.querySelector(
                        ".admin-client-pricing-tier-display"
                    );


                const editor =
                    card?.querySelector(
                        ".admin-client-pricing-tier-editor"
                    );


                if (
                    editor
                ) {

                    editor.hidden =
                        true;

                }


                if (
                    display
                ) {

                    display.hidden =
                        false;

                }


                console.log(
                    "Updated client pricing tier:",
                    clientId,
                    pricingTier
                );


            } catch (
                error
            ) {


                console.error(
                    "Unable to update client pricing tier:",
                    error
                );


            } finally {


                pricingTierSaveButton.disabled =
                    false;


                pricingTierSaveButton.textContent =
                    originalSaveText;


                if (
                    cancelButton
                ) {

                    cancelButton.disabled =
                        false;

                }

            }


            return;

        }


        // ========================================
        // BACK TO CLIENT DIRECTORY
        // ========================================

        const backButton =
            event.target.closest(
                "#admin-client-household-back"
            );


        if (
            backButton
        ) {

            closeAdminClientHousehold();

        }

    }
);

// ========================================
// ADMIN APP NAVIGATION STATE
// ========================================

let activeAdminScreen =
    "home";


let adminHomeSummaryTimer =
    null;


const ADMIN_SCREEN_TITLES = {

    home:
        "Home",

    schedule:
        "Schedule",

    clients:
        "Clients",

    messages:
        "Messages",

    more:
        "More"

};


// ========================================
// START HOME SUMMARY TIMER
// ========================================

function startAdminHomeSummaryTimer() {


    if (
        adminHomeSummaryTimer
    ) {

        clearInterval(
            adminHomeSummaryTimer
        );

    }


    renderAdminTodaySummary();


    adminHomeSummaryTimer =
        setInterval(
            () => {

                if (
                    activeAdminScreen ===
                    "home"
                ) {

                    renderAdminTodaySummary();

                }

            },
            1000
        );

}


// ========================================
// STOP HOME SUMMARY TIMER
// ========================================

function stopAdminHomeSummaryTimer() {


    if (
        !adminHomeSummaryTimer
    ) {

        return;

    }


    clearInterval(
        adminHomeSummaryTimer
    );


    adminHomeSummaryTimer =
        null;

}

// ========================================
// SETUP ADMIN APP NAVIGATION
// ========================================
function setupAdminAppNavigation() {

    const navButtons =
        document.querySelectorAll(
            "[data-admin-screen]"
        );


    navButtons.forEach(
        button => {

            button.addEventListener(
                "click",
                () => {

                    const screenName =
                        String(
                            button.dataset.adminScreen ||
                            ""
                        )
                            .trim()
                            .toLowerCase();


                    if (!screenName) {
                        return;
                    }


                    // ========================================
                    // MESSAGES USE EXISTING DRAWER
                    // ========================================

                    if (
                        screenName ===
                        "messages"
                    ) {

                        setAdminNavigationState(
                            "messages"
                        );


                        openAdminMessaging();


                        return;

                    }


                    showAdminAppScreen(
                        screenName
                    );

                }
            );

        }
    );


    // ========================================
    // RESTORE NAV AFTER MESSAGE DRAWER CLOSE
    // ========================================

    const messageCloseButton =
        document.getElementById(
            "admin-message-close"
        );


    const messageBackdrop =
        document.getElementById(
            "admin-message-backdrop"
        );


    messageCloseButton
        ?.addEventListener(
            "click",
            restoreAdminNavigationState
        );


    messageBackdrop
        ?.addEventListener(
            "click",
            restoreAdminNavigationState
        );


    document.addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                "Escape"
            ) {

                restoreAdminNavigationState();

            }

        }
    );


    // ========================================
    // FLOATING MESSAGE BUTTON
    // ========================================

    const messageLauncher =
        document.getElementById(
            "admin-message-launcher"
        );


    messageLauncher
        ?.addEventListener(
            "click",
            () => {

                setAdminNavigationState(
                    "messages"
                );

            }
        );


    // ========================================
    // INITIAL SCREEN
    // ========================================

    showAdminAppScreen(
        activeAdminScreen
    );

}


// ========================================
// SHOW ADMIN APP SCREEN
// ========================================

function showAdminAppScreen(
    screenName
) {

    const validScreens =
        [
            "home",
            "schedule",
            "clients",
            "more"
        ];


    if (
        !validScreens.includes(
            screenName
        )
    ) {

        return;

    }


    // ========================================
    // CLOSE MESSAGE DRAWER
    // ========================================

    closeAdminMessaging();


    // ========================================
    // UPDATE ACTIVE SCREEN
    // ========================================

    activeAdminScreen =
        screenName;


    const panels =
        document.querySelectorAll(
            "[data-admin-screen-panel]"
        );


    panels.forEach(
        panel => {

            const isActive =
                panel.dataset.adminScreenPanel ===
                screenName;


            panel.hidden =
                !isActive;


            panel.classList.toggle(
                "admin-app-screen-active",
                isActive
            );

        }
    );


    // ========================================
    // UPDATE NAVIGATION
    // ========================================

    setAdminNavigationState(
        screenName
    );
    
    // ========================================
    // REFRESH HOME
    // ========================================
    
    if (
        screenName ===
        "home"
    ) {
    
        startAdminHomeSummaryTimer();
    
        renderAdminNeedsAttention();
    
        renderAdminBestVisitRoute();
    
        renderAdminFinancialSnapshot();
    
    } else {
    
        stopAdminHomeSummaryTimer();
    
    }
    
    // ========================================
    // REFRESH SCHEDULE
    // ========================================
    
    if (
        screenName ===
        "schedule"
    ) {
    
        renderAdminCalendar();
    
        renderAdminDayServices();
    
    }
    
    
    // ========================================
    // REFRESH CLIENTS
    // ========================================
    
    if (
        screenName ===
        "clients"
    ) {
    
        closeAdminClientHousehold();
    
        setupAdminClientDirectory();
    
    }
    
    
    // ========================================
    // RETURN TO TOP
    // ========================================

    window.scrollTo({
        top: 0,
        left: 0,
        behavior: "auto"
    });

}


// ========================================
// SET ADMIN NAVIGATION STATE
// ========================================

function setAdminNavigationState(
    screenName
) {

    const navButtons =
        document.querySelectorAll(
            "[data-admin-screen]"
        );


    navButtons.forEach(
        button => {

            const isActive =
                button.dataset.adminScreen ===
                screenName;


            button.classList.toggle(
                "admin-app-nav-item-active",
                isActive
            );


            if (
                isActive
            ) {

                button.setAttribute(
                    "aria-current",
                    "page"
                );

            } else {

                button.removeAttribute(
                    "aria-current"
                );

            }

        }
    );


    const title =
        document.getElementById(
            "admin-screen-title"
        );


    if (title) {

        title.textContent =
            ADMIN_SCREEN_TITLES[
                screenName
            ] ||
            "Home";

    }

}


// ========================================
// RESTORE ADMIN NAVIGATION STATE
// ========================================

function restoreAdminNavigationState() {

    setAdminNavigationState(
        activeAdminScreen
    );

}

// ========================================
// SERVICES & PRICING MODAL
// ========================================

const adminServicesPricingModal =
    document.getElementById("admin-services-pricing-modal");

const adminOpenServicesPricingButton =
    document.getElementById("admin-open-services-pricing");

const adminServicesPricingCloseButton =
    document.getElementById("admin-services-pricing-close");

const adminPricingList =
    document.getElementById("admin-services-pricing-list");

const adminPricingTiers = [
    "standard",
    "grandfathered",
    "preferred"
];

const adminPricingTierLabels = [
    "Standard",
    "Legacy",
    "Preferred"
];

const adminPricingGroups = [
    {
        key: "15-minute",
        title: "15-Minute Walk / Drop-In",
        option: "15_min",
        types: ["dog_walking", "drop_in"],
        kind: "visits"
    },
    {
        key: "30-minute",
        title: "30-Minute Walk / Drop-In",
        option: "30_min",
        types: ["dog_walking", "drop_in"],
        kind: "visits"
    },
    {
        key: "60-minute",
        title: "60-Minute Walk / Drop-In",
        option: "60_min",
        types: ["dog_walking", "drop_in"],
        kind: "visits"
    },
    {
        key: "pet-sitting-4-hour",
        title: "Basic Sit — 4 Hours",
        option: "basic_4_hour",
        types: ["pet_sitting"],
        kind: "sitting"
    },
    {
        key: "pet-sitting-6-hour",
        title: "Extended Sit — 6 Hours",
        option: "extended_6_hour",
        types: ["pet_sitting"],
        kind: "sitting"
    },
    {
        key: "pet-sitting-8-hour",
        title: "Standard Sit — 8 Hours",
        option: "standard_8_hour",
        types: ["pet_sitting"],
        kind: "sitting"
    },
    {
        key: "pet-sitting-12-hour",
        title: "VIP Sit — 12 Hours",
        option: "vip_12_hour",
        types: ["pet_sitting"],
        kind: "sitting"
    },
    {
        key: "pet-sitting-overnight",
        title: "Overnight Pet Sitting — 12 Hours",
        option: "overnight_12_hour",
        types: ["pet_sitting"],
        kind: "sitting"
    },
    {
        key: "boarding",
        title: "VIP Overnight Boarding",
        option: "vip_overnight",
        types: ["dog_boarding"],
        kind: "boarding"
    }
];

const adminPricingFeeFields = {
    visits: [
        ["additional_pet_fee", "Additional pet / visit"],
        ["after_6_fee", "After 6 PM"],
        ["after_8_fee", "After 8 PM — total fee"],
        ["holiday_fee", "Holiday / visit"]
    ],
    sitting: [
        ["holiday_fee", "Holiday / session"]
    ],
    boarding: [
        ["large_dog_fee", "Over 50 lb / pet / night"],
        ["holiday_fee", "Holiday / night"]
    ]
};

let adminPricingRows = [];
let adminPricingLoadId = 0;
let adminPricingSaving = false;


// ========================================
// PRICING ROW HELPERS
// ========================================

function adminPricingGroupRows(group) {
    return adminPricingRows.filter(row =>
        group.types.includes(row.service_type) &&
        row.service_option === group.option &&
        adminPricingTiers.includes(row.pricing_tier)
    );
}

function adminPricingCommonValue(rows, field) {
    const values = rows.map(row => row[field]);

    if (
        !values.length ||
        values.some(value =>
            value === null ||
            !Number.isFinite(Number(value))
        )
    ) {
        return "";
    }

    return values.every(value =>
        Number(value) === Number(values[0])
    )
        ? String(Number(values[0]))
        : "";
}

function adminPricingField(label, attribute, key, value) {
    return `
        <label class="admin-service-rate-field">
            <span>${label}</span>

            <div class="admin-service-rate-input">
                <span aria-hidden="true">$</span>

                <input
                    type="number"
                    min="0"
                    max="999999.99"
                    step="0.01"
                    inputmode="decimal"
                    aria-label="${label}"
                    ${attribute}="${key}"
                    value="${value}"
                    data-original="${value}"
                    placeholder="Varies"
                    readonly
                >
            </div>
        </label>
    `;
}


// ========================================
// RENDER SERVICE PRICING CARDS
// ========================================

function renderAdminPricingCards() {
    if (!adminPricingList) return;

    adminPricingList.innerHTML =
        adminPricingGroups.map(group => {
            const rows = adminPricingGroupRows(group);

            const complete = group.types.every(type =>
                adminPricingTiers.every(tier =>
                    rows.filter(row =>
                        row.service_type === type &&
                        row.pricing_tier === tier
                    ).length === 1
                )
            );

            const allActive =
                rows.length > 0 &&
                rows.every(row => row.active === true);

            const anyActive =
                rows.some(row => row.active === true);

            const status =
                !complete
                    ? "Pricing unavailable"
                    : allActive
                        ? "Active"
                        : anyActive
                            ? "Mixed availability"
                            : "Inactive";

            const baseFields =
                adminPricingTiers.map((tier, index) =>
                    adminPricingField(
                        adminPricingTierLabels[index],
                        "data-price-tier",
                        tier,
                        adminPricingCommonValue(
                            rows.filter(row =>
                                row.pricing_tier === tier
                            ),
                            "base_price"
                        )
                    )
                ).join("");

            const fees =
                adminPricingFeeFields[group.kind]
                    .map(([field, label]) =>
                        adminPricingField(
                            label,
                            "data-price-fee",
                            field,
                            adminPricingCommonValue(rows, field)
                        )
                    )
                    .join("");

            const notes =
                group.key === "pet-sitting-overnight"
                    ? "8 PM–8 AM or 9 PM–9 AM the next morning, in the client's home. Additional pets included. Five-day discounts apply; the holiday fee is added afterward based on the starting date."
                    : group.kind === "boarding"
                    ? "Drop-off from 8 AM. Pickup by noon. Noon–3 PM pickup: $50 extended care. After 3 PM: an additional night. Pickup rules are shown for reference and are not edited here."
                    : group.kind === "sitting"
                        ? "Additional pets included. Holiday fee applies per session."
                        : "The after-8-PM field is the total evening fee: $10 means $5 after 6 PM plus another $5 after 8 PM. Walks and drop-ins share these settings.";

            return `
                <article
                    class="admin-service-pricing-card admin-pricing-v2-card"
                    data-pricing-key="${group.key}"
                >
                    <div class="admin-pricing-v2-heading">
                        <h3>${group.title}</h3>

                        <span class="admin-service-status">
                            ${status}
                        </span>
                    </div>

                    <div class="admin-service-pricing-rates">
                        ${baseFields}
                    </div>

                    <div class="admin-pricing-v2-fees">
                        <strong>Surcharges</strong>

                        <div class="admin-pricing-v2-fee-grid">
                            ${fees}
                        </div>

                        <p class="admin-pricing-v2-note">
                            ${notes}
                        </p>

                        <p class="admin-pricing-v2-note">
                            Surcharge edits apply to Standard, Legacy
                            and Preferred. “Varies” keeps existing amounts
                            until you enter a replacement.
                        </p>
                    </div>

                    <p
                        class="admin-pricing-v2-message"
                        role="status"
                    ></p>

                    <div class="admin-pricing-v2-actions">
                        <button
                            type="button"
                            data-pricing-action="edit"
                            ${complete ? "" : "disabled"}
                        >
                            Edit
                        </button>

                        <button
                            type="button"
                            data-pricing-action="toggle"
                            data-next-active="${!allActive}"
                            ${complete ? "" : "disabled"}
                        >
                            ${allActive ? "Deactivate" : "Activate"}
                        </button>

                        <button
                            type="button"
                            data-pricing-action="cancel"
                            hidden
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            data-pricing-action="save"
                            hidden
                        >
                            Save Changes
                        </button>
                    </div>
                </article>
            `;
        }).join("");
}


// ========================================
// LOAD ADMIN SERVICE PRICING
// ========================================

async function loadAdminServicePricing(background = false) {
    const deferRefresh = () =>
        background && (
            adminPricingSaving ||
            adminPricingList?.querySelector(
                ".admin-service-is-editing"
            ) ||
            window.PawsLiveSync?.deferForms(
                "#admin-services-pricing-modal",
                "service_prices"
            )
        );

    if (deferRefresh()) return;

    const request = ++adminPricingLoadId;

    if (!background && adminPricingList) {
        adminPricingList.textContent =
            "Loading service prices…";
    }

    try {
        const { data, error } =
            await supabaseClient.rpc(
                "get_admin_service_prices"
            );

        if (error) throw error;

        if (
            request !== adminPricingLoadId ||
            deferRefresh()
        ) {
            return;
        }

        adminPricingRows = data || [];
        renderAdminPricingCards();

    } catch (error) {
        if (request !== adminPricingLoadId) return;

        console.error(
            "Service pricing load failed:",
            error
        );

        if (!background && adminPricingList) {
            adminPricingList.innerHTML = `<p data-pis-tone="error">Couldn't load prices. Close and reopen this window to try again.</p>`;
        }
    }
}


// ========================================
// OPEN SERVICES & PRICING
// ========================================

async function openAdminServicesPricingModal() {
    if (!adminServicesPricingModal) return;

    adminServicesPricingModal.hidden = false;

    document.body.classList.add(
        "admin-services-pricing-open"
    );

    const description =
        adminServicesPricingModal.querySelector(
            ".admin-services-pricing-header p"
        );

    if (description) {
        description.textContent =
            "Manage Standard, Legacy and Preferred prices, surcharges and service availability.";
    }

    await loadAdminServicePricing();

    adminServicesPricingCloseButton?.focus();
}


// ========================================
// CLOSE SERVICES & PRICING
// ========================================

function closeAdminServicesPricingModal() {
    if (
        !adminServicesPricingModal ||
        adminPricingSaving
    ) {
        return;
    }

    ++adminPricingLoadId;

    adminServicesPricingModal.hidden = true;

    document.body.classList.remove(
        "admin-services-pricing-open"
    );

    adminOpenServicesPricingButton?.focus();
}


// ========================================
// SERVICE EDIT STATE
// ========================================

function setAdminPricingEditing(card, editing) {
    card.classList.toggle(
        "admin-service-is-editing",
        editing
    );

    card.querySelectorAll("input").forEach(input => {
        input.readOnly = !editing;

        if (!editing) {
            input.value = input.dataset.original;
            window.PisFormErrors?.clear?.(input);      // Cancel takes any "check this" message with it
        }
    });

    card.querySelectorAll(
        "[data-pricing-action]"
    ).forEach(button => {
        const isEditAction =
            ["cancel", "save"].includes(
                button.dataset.pricingAction
            );

        button.hidden = editing !== isEditAction;
    });

    card.querySelector(
        ".admin-pricing-v2-message"
    ).textContent = "";
}


// ========================================
// SAVE ADMIN SERVICE PRICING
// ========================================

async function saveAdminPricingCard(
    card,
    active = null
) {
    const group =
        adminPricingGroups.find(item =>
            item.key === card.dataset.pricingKey
        );

    const message =
        card.querySelector(
            ".admin-pricing-v2-message"
        );

    const prices = {};
    const fees = {};

    for (const input of card.querySelectorAll("input")) {
        if (
            input.value === input.dataset.original ||
            active !== null
        ) {
            continue;
        }

        const value = Number(input.value);

        if (
            !input.value.trim() ||
            !input.checkValidity() ||
            !Number.isFinite(value) ||
            value < 0
        ) {
            message.textContent = "Enter a valid dollar amount with at most two decimal places.";
                if (window.PisFormErrors) {
                    // A price box is too narrow to hold a sentence: the box gets the red outline and
                    // the message goes under the whole row of boxes.
                    const note = window.PisFormErrors.fromPageMessage(input);
                    const row = input.closest(".admin-service-pricing-rates, .admin-pricing-v2-fee-grid");
                    if (note && row) row.insertAdjacentElement("afterend", note);
                } else input.focus();
                return;
        }

        if (input.dataset.priceTier) {
            prices[input.dataset.priceTier] = value;
        }

        if (input.dataset.priceFee) {
            fees[input.dataset.priceFee] = value;
        }
    }

    if (
        active === null &&
        !Object.keys(prices).length &&
        !Object.keys(fees).length
    ) {
        setAdminPricingEditing(card, false);
        return;
    }

    const disabledBeforeSave =
        new Map(
            [
                ...adminPricingList.querySelectorAll(
                    "button, input"
                )
            ].map(element => [
                element,
                element.disabled
            ])
        );

    adminPricingSaving = true;

    adminPricingList.querySelectorAll(
        "button, input"
    ).forEach(element => {
        element.disabled = true;
    });

    message.textContent = "Saving…";

    try {
        const { error } =
            await supabaseClient.rpc(
                "save_admin_service_pricing_v2",
                {
                    p_service_key: group.key,
                    p_prices: prices,
                    p_fees: fees,
                    p_active: active,
                    p_expected: adminPricingGroupRows(group)
                }
            );

        if (error) throw error;

        await loadAdminServicePricing();

    } catch (error) {
        console.error(
            "Service pricing save failed:",
            error
        );

        message.textContent =
            error?.message ||
            "Couldn't save. Your changes are still here; please try again.";

    } finally {
        adminPricingSaving = false;

        if (card.isConnected) {
            disabledBeforeSave.forEach(
                (disabled, element) => {
                    element.disabled = disabled;
                }
            );
        }
    }
}


// ========================================
// PRICING BUTTON HANDLERS
// ========================================

adminOpenServicesPricingButton?.addEventListener(
    "click",
    openAdminServicesPricingModal
);

adminServicesPricingCloseButton?.addEventListener(
    "click",
    closeAdminServicesPricingModal
);

adminServicesPricingModal?.addEventListener(
    "click",
    async event => {
        if (adminPricingSaving) return;

        if (
            event.target.closest(
                "[data-close-services-pricing]"
            )
        ) {
            closeAdminServicesPricingModal();
            return;
        }

        const button =
            event.target.closest(
                "[data-pricing-action]"
            );

        if (!button) return;

        const card =
            button.closest(
                "[data-pricing-key]"
            );

        const action =
            button.dataset.pricingAction;

        if (action === "edit") {
            adminPricingList.querySelectorAll(
                ".admin-service-is-editing"
            ).forEach(other => {
                setAdminPricingEditing(other, false);
            });

            setAdminPricingEditing(card, true);
            card.querySelector("input")?.focus();

        } else if (action === "cancel") {
            setAdminPricingEditing(card, false);

        } else if (action === "save") {
            await saveAdminPricingCard(card);

        } else if (action === "toggle") {
            await saveAdminPricingCard(
                card,
                button.dataset.nextActive === "true"
            );
        }
    }
);


// ========================================
// PRICING ESCAPE KEY
// ========================================

document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;

    const household =
        document.getElementById(
            "admin-client-household-detail"
        );

    if (household && !household.hidden) {
        closeAdminClientHousehold();

    } else if (
        adminServicesPricingModal &&
        !adminServicesPricingModal.hidden
    ) {
        closeAdminServicesPricingModal();
    }
});

// ========================================
// ADMIN PORTAL INTRO
// ========================================

function startAdminPortalIntro() {

    const intro =
        document.getElementById(
            "admin-portal-intro"
        );

    const video =
        document.getElementById(
            "admin-portal-intro-video"
        );

    const inactiveIntro = {
        dashboardFinished() {}
    };


    if (
        !intro ||
        !video
    ) {

        return inactiveIntro;

    }


    const isMobile =
        window.matchMedia(
            "(max-width: 700px)"
        ).matches;

    const isInstalled =
        window.matchMedia(
            "(display-mode: standalone)"
        ).matches ||
        window.navigator.standalone === true;

    const reducedMotion =
        window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;


    if (
        (!isMobile && !isInstalled) ||
        reducedMotion
    ) {

        intro.remove();

        return inactiveIntro;

    }


    let dismissed =
        false;

    let dashboardFinished =
        false;

    let videoFinished =
        false;

    let safetyTimer;


    function dismissIntro() {

        if (
            dismissed
        ) {

            return;

        }


        dismissed =
            true;


        window.clearTimeout(
            safetyTimer
        );


        document.body.classList.remove(
            "admin-portal-intro-open"
        );


        intro.classList.add(
            "is-leaving"
        );


        window.setTimeout(
            () => {

                video.pause();

                intro.remove();

            },
            400
        );

    }


    function finishWhenReady() {

        if (
            dashboardFinished &&
            videoFinished
        ) {

            dismissIntro();

        }

    }


    video.addEventListener(
        "ended",
        () => {

            videoFinished =
                true;

            finishWhenReady();

        },
        {
            once: true
        }
    );


    video.addEventListener(
        "error",
        dismissIntro,
        {
            once: true
        }
    );


    video
        .querySelector(
            "source"
        )
        ?.addEventListener(
            "error",
            dismissIntro,
            {
                once: true
            }
        );


    safetyTimer =
        window.setTimeout(
            dismissIntro,
            15000
        );


    video.muted =
        true;

    video.defaultMuted =
        true;


    intro.classList.add(
        "is-active"
    );


    document.body.classList.add(
        "admin-portal-intro-open"
    );


    try {

        const playback =
            video.play();


        if (
            playback &&
            typeof playback.catch ===
                "function"
        ) {

            playback.catch(
                dismissIntro
            );

        }

    } catch (error) {

        dismissIntro();

    }


    return {

        dashboardFinished(
            success
        ) {

            dashboardFinished =
                true;


            if (
                !success
            ) {

                dismissIntro();

                return;

            }


            finishWhenReady();

        }

    };

}


// ========================================
// ANDROID APP SPLASH SCREEN
// ========================================
// The app keeps its orange logo splash on screen until the first
// screen is ready, so there's no flash in between. Does nothing
// on the website.
let pawsSplashRetriesStarted = false;

function hidePawsSplash() {
    const hideNow = () => {
        try {
            window.Capacitor?.Plugins?.SplashScreen?.hide?.({ fadeOutDuration: 250 });
        } catch (error) { /* not in the app */ }
    };
    hideNow();
    // Android can still be putting the splash up when the page is
    // already ready (e.g. coming back from the camera), so ask again
    // a few times. Hiding an already-hidden splash does nothing.
    if (!pawsSplashRetriesStarted) {
        pawsSplashRetriesStarted = true;
        [300, 800, 1500].forEach(ms => window.setTimeout(hideNow, ms));
    }
}

// ========================================
// START
// ========================================

async function initializeAdminPortal() {

    const adminIntro =
        startAdminPortalIntro();

    window.setTimeout(hidePawsSplash, 4000);

    if (document.getElementById("admin-portal-intro")) {
        hidePawsSplash();
    }

    let dashboardReady = false;

    const fastStarted =
        await fastStartAdminFromCache();

    if (!fastStarted) {
        document.documentElement.classList.remove(
            "pis-instant-start"
        );
    }

    if (fastStarted) {
        dashboardReady = true;
        adminIntro.dashboardFinished(true);
        setupAdminAppNavigation();
        hidePawsSplash();
    }

    try {

        await loadAdminDashboard({
            background: fastStarted
        });

        const adminContent =
            document.getElementById("admin-content");

        dashboardReady =
            fastStarted ||
            adminContent?.style.display === "block";

        if (currentUser && currentProfile) {
            await initializeAdminMessaging();
            setupAdminBusinessRealtime();
        }

        if (!fastStarted) {
            setupAdminAppNavigation();
        }

    } catch (error) {

        console.error(
            "Admin portal initialization failed:",
            error
        );

    } finally {

        if (!fastStarted) {
            adminIntro.dashboardFinished(
                dashboardReady
            );
        }

        hidePawsSplash();
    }
}

// Allow the page's startup listeners to install
// the service layout and other enhancements
// before rendering the cached dashboard.

let adminPortalStartQueued = false;

function queueAdminPortalStart() {

    if (adminPortalStartQueued) {
        return;
    }

    adminPortalStartQueued = true;

    window.setTimeout(() => {

        initializeAdminPortal().catch(error => {

            console.error(
                "Admin portal startup failed:",
                error
            );

        });

    }, 0);
}

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        queueAdminPortalStart,
        { once: true }
    );

} else {

    queueAdminPortalStart();
}

// ========================================
// VISIT PHOTO RESIZING
// ========================================
//
// Paste this entire block at the BOTTOM of
// admin.js.
//
// It redefines uploadVisitReportMedia(). In
// JavaScript the LAST function declaration of
// a name wins, so this version replaces the
// original automatically -- the old one above
// can stay exactly where it is.
//
// What changes:
//
// Before: the camera original (1-2 MB) was
//         uploaded as-is.
//
// After:  two resized JPEGs are uploaded.
//
//         photo.jpg        ~1600px  ~250 KB
//         photo-thumb.jpg  ~400px    ~35 KB
//
// The full-size original is never uploaded.
// ========================================


// ========================================
// RESIZE SETTINGS
// ========================================

const VISIT_PHOTO_DISPLAY_MAX_EDGE =
    1600;


const VISIT_PHOTO_DISPLAY_QUALITY =
    0.82;


const VISIT_PHOTO_THUMB_MAX_EDGE =
    400;


const VISIT_PHOTO_THUMB_QUALITY =
    0.7;


// ========================================
// THUMBNAIL PATH
// ========================================
//
// The database stores one storage_path. The
// thumbnail path is derived from it, so no
// schema change is needed.
//
//   12/visit-abc123.jpg
//   12/visit-abc123-thumb.jpg
// ========================================

function getVisitPhotoThumbPath(
    storagePath
) {

    const path =
        String(
            storagePath ||
            ""
        );


    const dotIndex =
        path.lastIndexOf(
            "."
        );


    if (
        dotIndex <=
        0
    ) {

        return `${path}-thumb`;

    }


    return (
        `${path.slice(
            0,
            dotIndex
        )}-thumb${path.slice(
            dotIndex
        )}`
    );

}


// ========================================
// LOAD FILE INTO AN IMAGE
// ========================================

function loadVisitPhotoImage(
    file
) {

    return new Promise(
        (
            resolve,
            reject
        ) => {


            const objectUrl =
                URL.createObjectURL(
                    file
                );


            const image =
                new Image();


            image.onload =
                () => {

                    URL.revokeObjectURL(
                        objectUrl
                    );


                    resolve(
                        image
                    );

                };


            image.onerror =
                () => {

                    URL.revokeObjectURL(
                        objectUrl
                    );


                    reject(
                        new Error(
                            "The photo could not be read."
                        )
                    );

                };


            image.src =
                objectUrl;

        }
    );

}


// ========================================
// RESIZE TO A JPEG BLOB
// ========================================

function resizeVisitPhotoImage(
    image,
    maxEdge,
    quality
) {

    return new Promise(
        (
            resolve,
            reject
        ) => {


            const sourceWidth =
                image.naturalWidth ||
                image.width;


            const sourceHeight =
                image.naturalHeight ||
                image.height;


            if (
                !sourceWidth ||
                !sourceHeight
            ) {

                reject(
                    new Error(
                        "The photo has no readable size."
                    )
                );


                return;

            }


            // ========================================
            // NEVER UPSCALE
            // ========================================

            const scale =
                Math.min(
                    1,
                    maxEdge /
                    Math.max(
                        sourceWidth,
                        sourceHeight
                    )
                );


            const targetWidth =
                Math.round(
                    sourceWidth *
                    scale
                );


            const targetHeight =
                Math.round(
                    sourceHeight *
                    scale
                );


            const canvas =
                document.createElement(
                    "canvas"
                );


            canvas.width =
                targetWidth;


            canvas.height =
                targetHeight;


            const context =
                canvas.getContext(
                    "2d"
                );


            if (
                !context
            ) {

                reject(
                    new Error(
                        "This device could not process the photo."
                    )
                );


                return;

            }


            // ========================================
            // WHITE BACKGROUND
            // ========================================
            //
            // JPEG has no transparency, so a PNG
            // with a clear background would turn
            // black without this.
            // ========================================

            context.fillStyle =
                "#ffffff";


            context.fillRect(
                0,
                0,
                targetWidth,
                targetHeight
            );


            context.imageSmoothingEnabled =
                true;


            context.imageSmoothingQuality =
                "high";


            context.drawImage(
                image,
                0,
                0,
                targetWidth,
                targetHeight
            );


            canvas.toBlob(
                blob => {


                    if (
                        !blob
                    ) {

                        reject(
                            new Error(
                                "The resized photo could not be created."
                            )
                        );


                        return;

                    }


                    resolve(
                        blob
                    );

                },
                "image/jpeg",
                quality
            );

        }
    );

}


// ========================================
// BUILD DISPLAY + THUMBNAIL
// ========================================

async function buildVisitPhotoVersions(
    file
) {

    const image =
        await loadVisitPhotoImage(
            file
        );


    const [
        displayBlob,
        thumbBlob
    ] =
        await Promise.all([

            resizeVisitPhotoImage(
                image,
                VISIT_PHOTO_DISPLAY_MAX_EDGE,
                VISIT_PHOTO_DISPLAY_QUALITY
            ),

            resizeVisitPhotoImage(
                image,
                VISIT_PHOTO_THUMB_MAX_EDGE,
                VISIT_PHOTO_THUMB_QUALITY
            )

        ]);


    console.log(
        "Visit photo resized:",
        `${Math.round(
            file.size /
            1024
        )} KB`,
        "→",
        `${Math.round(
            displayBlob.size /
            1024
        )} KB + ${Math.round(
            thumbBlob.size /
            1024
        )} KB`
    );


    return {

        displayBlob,

        thumbBlob

    };

}


// ========================================
// UPLOAD VISIT PHOTO
// ========================================
//
// Replaces the original uploadVisitReportMedia.
// Same signature, same call sites.
// ========================================

async function uploadVisitReportMedia(
    visitId,
    file,
    photoType,
    sortOrder
) {


    // ========================================
    // RESIZE BEFORE UPLOAD
    // ========================================

    let displayBlob =
        null;


    let thumbBlob =
        null;


    let extension =
        "jpg";


    let contentType =
        "image/jpeg";


    try {


        const versions =
            await buildVisitPhotoVersions(
                file
            );


        displayBlob =
            versions.displayBlob;


        thumbBlob =
            versions.thumbBlob;


    } catch (
        error
    ) {


        // ========================================
        // RESIZE FAILED
        // UPLOAD THE ORIGINAL SO THE VISIT
        // REPORT IS NEVER BLOCKED
        // ========================================

        console.warn(
            "Visit photo resize failed. Uploading the original file.",
            error
        );


        displayBlob =
            file;


        thumbBlob =
            null;


        extension =
            getFileExtensionForMime(
                file.type
            );


        contentType =
            file.type;

    }


    const storagePath =
        `${visitId}/${photoType}-${crypto.randomUUID()}.${extension}`;


    // ========================================
    // UPLOAD DISPLAY VERSION
    // ========================================

    const {
        error: uploadError
    } =
        await supabaseClient
            .storage
            .from(
                VISIT_MEDIA_BUCKET
            )
            .upload(
                storagePath,
                displayBlob,
                {
                    contentType:
                        contentType,

                    cacheControl:
                        "3600",

                    upsert:
                        false
                }
            );


    if (
        uploadError
    ) {

        throw uploadError;

    }


    // ========================================
    // UPLOAD THUMBNAIL
    // ========================================
    //
    // A failed thumbnail is not fatal. The
    // portal falls back to the display version.
    // ========================================

    if (
        thumbBlob
    ) {


        const {
            error: thumbUploadError
        } =
            await supabaseClient
                .storage
                .from(
                    VISIT_MEDIA_BUCKET
                )
                .upload(
                    getVisitPhotoThumbPath(
                        storagePath
                    ),
                    thumbBlob,
                    {
                        contentType:
                            "image/jpeg",

                        cacheControl:
                            "3600",

                        upsert:
                            false
                    }
                );


        if (
            thumbUploadError
        ) {

            console.warn(
                "Visit photo thumbnail upload failed:",
                thumbUploadError
            );

        }

    }


    // ========================================
    // SAVE DATABASE RECORD
    // ========================================

    const {
        error: databaseError
    } =
        await supabaseClient
            .from("visit_photos")
            .insert({

                visit_id:
                    visitId,

                storage_path:
                    storagePath,

                photo_type:
                    photoType,

                sort_order:
                    sortOrder

            });


    if (
        databaseError
    ) {


        await supabaseClient
            .storage
            .from(
                VISIT_MEDIA_BUCKET
            )
            .remove([

                storagePath,

                getVisitPhotoThumbPath(
                    storagePath
                )

            ]);


        throw databaseError;

    }


    // A framing chosen before this photo was uploaded (Adjust Cover on a new photo). It is in
    // fractions of the photo, and the resize above keeps the photo's shape, so it fits the uploaded copy.
    const cover = pendingVisitPhotoCovers.get(file);
    if (cover && window.PisCover) {
        try { await window.PisCover.save(storagePath, cover); }
        catch (error) { console.warn("Cover not saved:", error?.message || error); }
    }
}

// ========================================
// REVIEW CLAIM APPROVALS
// ========================================
//
// Paste this entire block at the BOTTOM of
// admin.js.
//
// Adds a "Review Credit" card to the admin
// Home screen listing clients who say they
// left a Google review, with Approve and
// Deny buttons.
//
// Approving pays the credit through
// add_manual_client_credit(), so it shows up
// in the client's account credit immediately.
// ========================================


// ========================================
// SETTINGS
// ========================================

const REVIEW_CREDIT_DEFAULT_AMOUNT =
    10;


// ========================================
// STATE
// ========================================

let adminReviewClaims =
    [];


// ========================================
// GET OR CREATE THE ADMIN CARD
// ========================================

function getAdminReviewClaimCard() {

    let card =
        document.getElementById(
            "admin-review-claims"
        );


    if (
        card
    ) {

        return card;

    }


    const homePanel =
        document.querySelector(
            '[data-admin-screen-panel="home"]'
        );


    if (
        !homePanel
    ) {

        return null;

    }


    card =
        document.createElement(
            "section"
        );


    card.id =
        "admin-review-claims";


    card.className =
        "admin-review-claims";


    card.hidden =
        true;


    // ========================================
    // SIT UNDER NEEDS ATTENTION
    // ========================================

    const needsAttention =
        document.getElementById(
            "admin-needs-attention"
        );


    if (
        needsAttention
    ) {

        needsAttention.insertAdjacentElement(
            "afterend",
            card
        );

    } else {

        homePanel.prepend(
            card
        );

    }


    return card;

}


// ========================================
// LOAD CLAIMS
// ========================================

async function loadAdminReviewClaims() {

    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .rpc(
                    "admin_list_review_claims"
                );


        if (
            error
        ) {

            throw error;

        }


        adminReviewClaims =
            data ||
            [];

    }
    catch (
        error
    ) {

        console.error(
            "Review claim load error:",
            error
        );


        adminReviewClaims =
            [];

    }


    renderAdminReviewClaims();

}


// ========================================
// FORMAT CLAIM TIME
// ========================================

function formatReviewClaimTime(
    timestamp
) {

    if (
        !timestamp
    ) {

        return "";

    }


    const date =
        new Date(
            timestamp
        );


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return "";

    }


    return date.toLocaleString(
        "en-US",
        {
            month:
                "short",

            day:
                "numeric",

            hour:
                "numeric",

            minute:
                "2-digit"
        }
    );

}


// ========================================
// RENDER CLAIMS
// ========================================

function renderAdminReviewClaims() {

    const card =
        getAdminReviewClaimCard();


    if (
        !card
    ) {

        return;

    }


    // ========================================
    // NOTHING WAITING
    // ========================================

    if (
        adminReviewClaims.length === 0
    ) {

        card.hidden =
            true;


        card.innerHTML =
            "";


        return;

    }


    card.hidden =
        false;


    card.innerHTML =
        `

            <div class="admin-review-claims-heading">

                <div>

                    <span class="admin-screen-eyebrow">
                        REVIEW CREDIT
                    </span>

                    <h3>
                        Review claims
                    </h3>

                    <p>
                        Check Google, then approve to pay
                        the credit.
                    </p>

                </div>


                <span class="admin-review-claims-count">
                    ${adminReviewClaims.length}
                </span>

            </div>


            <div class="admin-review-claim-list">

                ${adminReviewClaims
                    .map(
                        claim => {


                            const confirmed =
                                String(
                                    claim.status ||
                                    ""
                                ) === "confirmed";


                            return `

                                <article
                                    class="admin-review-claim ${
                                        confirmed
                                            ? "is-confirmed"
                                            : ""
                                    }"
                                    data-review-claim-id="${claim.id}"
                                >


                                    <div class="admin-review-claim-main">

                                        <strong>
                                            ${escapeHtml(
                                                claim.client_name ||
                                                claim.client_email ||
                                                "Client"
                                            )}
                                        </strong>

                                        <span>
                                            ${
                                                confirmed

                                                    ? "Says they left a review"

                                                    : "Opened Google, not confirmed yet"
                                            }
                                        </span>

                                        <span>
                                            Tapped ${escapeHtml(
                                                formatReviewClaimTime(
                                                    claim.clicked_at
                                                )
                                            )}
                                        </span>

                                    </div>


                                    <div class="admin-review-claim-actions">

                                        <input
                                            type="number"
                                            class="admin-review-claim-amount"
                                            value="${REVIEW_CREDIT_DEFAULT_AMOUNT}"
                                            min="1"
                                            step="1"
                                            inputmode="decimal"
                                            aria-label="Credit amount"
                                        >


                                        <button
                                            type="button"
                                            class="primary-button admin-review-claim-approve"
                                            data-review-claim-approve="${claim.id}"
                                        >
                                            Approve
                                        </button>


                                        <button
                                            type="button"
                                            class="secondary-button admin-review-claim-deny"
                                            data-review-claim-deny="${claim.id}"
                                        >
                                            Deny
                                        </button>

                                    </div>


                                </article>

                            `;

                        }
                    )
                    .join("")}

            </div>

        `;

}


// ========================================
// APPROVE A CLAIM
// ========================================

async function approveAdminReviewClaim(
    claimId,
    button
) {

    const claimElement =
        button.closest(
            "[data-review-claim-id]"
        );


    const amountInput =
        claimElement?.querySelector(
            ".admin-review-claim-amount"
        );


    const amount =
        Number(
            amountInput?.value ||
            REVIEW_CREDIT_DEFAULT_AMOUNT
        );


    if (
        !Number.isFinite(
            amount
        ) ||
        amount <= 0
    ) {

        if (window.PisFormErrors && amountInput) window.PisFormErrors.show(amountInput, "Enter a credit amount greater than $0.");
                else (window.pisNotice || window.alert)("Enter a credit amount greater than zero.");


        return;

    }


    button.disabled =
        true;


    button.textContent =
        "Approving...";


    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .rpc(
                    "admin_approve_review_claim",
                    {
                        p_claim_id:
                            Number(
                                claimId
                            ),

                        p_amount:
                            amount
                    }
                );


        if (
            error
        ) {

            throw error;

        }


        console.log(
            "Review credit applied. New balance:",
            data
        );


        await loadAdminReviewClaims();

    }
    catch (
        error
    ) {

        console.error(
            "Review claim approve error:",
            error
        );


        (window.pisNotice || window.alert)(
            error?.message ||
            "We couldn't approve that review claim."
        );


        button.disabled =
            false;


        button.textContent =
            "Approve";

    }

}


// ========================================
// DENY A CLAIM
// ========================================

async function denyAdminReviewClaim(
    claimId,
    button
) {

    const reason =
        window.prompt(
            "Why are you denying this claim? (optional)",
            "No matching review found"
        );


    if (
        reason === null
    ) {

        return;

    }


    button.disabled =
        true;


    button.textContent =
        "Saving...";


    try {

        const {
            error
        } =
            await supabaseClient
                .rpc(
                    "admin_deny_review_claim",
                    {
                        p_claim_id:
                            Number(
                                claimId
                            ),

                        p_reason:
                            reason ||
                            null
                    }
                );


        if (
            error
        ) {

            throw error;

        }


        await loadAdminReviewClaims();

    }
    catch (
        error
    ) {

        console.error(
            "Review claim deny error:",
            error
        );


        (window.pisNotice || window.alert)(
            error?.message ||
            "We couldn't update that review claim."
        );


        button.disabled =
            false;


        button.textContent =
            "Deny";

    }

}


// ========================================
// CLAIM ACTIONS
// ========================================

document.addEventListener(
    "click",
    async event => {


        const approveButton =
            event.target.closest(
                "[data-review-claim-approve]"
            );


        if (
            approveButton
        ) {

            await approveAdminReviewClaim(
                approveButton.dataset
                    .reviewClaimApprove,
                approveButton
            );


            return;

        }


        const denyButton =
            event.target.closest(
                "[data-review-claim-deny]"
            );


        if (
            denyButton
        ) {

            await denyAdminReviewClaim(
                denyButton.dataset
                    .reviewClaimDeny,
                denyButton
            );

        }

    }
);


// ========================================
// LOAD WITH THE HOME SCREEN
// ========================================

const originalRenderAdminNeedsAttention =
    renderAdminNeedsAttention;


renderAdminNeedsAttention =
    function () {

        originalRenderAdminNeedsAttention();


        loadAdminReviewClaims();

    };

// ========================================
// CLIENT BOOKING MINIMUM WAIVER
// ========================================

let adminMinimumWaiverRequest = 0;
const adminMinimumWaiverSaves = new Set();

function renderAdminMinimumWaiverState(button, status, enabled) {
    button.dataset.enabled = String(enabled);
    button.setAttribute("aria-checked", String(enabled));
    button.textContent = enabled ? "On" : "Off";
    button.disabled = false;

    status.textContent = enabled
        ? "One-day bookings allowed for walks and drop-ins."
        : "3-day minimum applies to walks and drop-ins.";
}

async function loadAdminClientMinimumWaiver(clientId) {
    const button = document.getElementById(
        "admin-client-minimum-waiver-toggle"
    );

    const status = document.getElementById(
        "admin-client-minimum-waiver-status"
    );

    if (!button || !status) return;

    const request = ++adminMinimumWaiverRequest;
    const id = String(clientId);

    button.dataset.clientId = id;
    delete button.dataset.enabled;
    button.disabled = true;
    button.textContent = "Loading…";
    button.setAttribute("aria-checked", "false");
    status.textContent = "Loading booking rule…";

    const stillCurrent = () =>
        request === adminMinimumWaiverRequest &&
        button.dataset.clientId === id;

    try {
        const { data, error } = await supabaseClient
            .from("client_booking_rules")
            .select("waive_minimum")
            .eq("client_id", id)
            .maybeSingle();

        if (error) throw error;
        if (!stillCurrent()) return;

        renderAdminMinimumWaiverState(
            button,
            status,
            data?.waive_minimum === true
        );

        if (adminMinimumWaiverSaves.has(id)) {
            button.disabled = true;
            button.textContent = "Saving…";
        }
    } catch (error) {
        if (!stillCurrent()) return;

        console.error("Booking minimum could not be loaded:", error);
        button.disabled = true;
        button.textContent = "Unavailable";
        status.textContent =
            "Could not load. Close and reopen this household to retry.";
    }
}

document.addEventListener("click", async event => {
    const button = event.target.closest?.(
        "#admin-client-minimum-waiver-toggle"
    );

    if (!button || button.disabled) return;

    const clientId = button.dataset.clientId;
    if (!clientId || adminMinimumWaiverSaves.has(clientId)) return;

    const enabled = button.dataset.enabled !== "true";
    const status = document.getElementById(
        "admin-client-minimum-waiver-status"
    );

    adminMinimumWaiverSaves.add(clientId);

    // Invalidate any earlier read for this card.
    ++adminMinimumWaiverRequest;

    button.disabled = true;
    button.textContent = "Saving…";
    if (status) status.textContent = "Saving booking rule…";

    let saveError = null;

    try {
        const { data, error } = await supabaseClient.rpc(
            "set_client_minimum_waiver",
            {
                p_client_id: clientId,
                p_enabled: enabled
            }
        );

        if (error) throw error;
        if (data !== enabled) {
            throw new Error("The change could not be confirmed.");
        }
    } catch (error) {
        console.error("Booking minimum could not be saved:", error);
        saveError = error?.message || "Unable to save the booking rule.";
    } finally {
        adminMinimumWaiverSaves.delete(clientId);

        if (button.dataset.clientId === clientId) {
            await loadAdminClientMinimumWaiver(clientId);

            if (saveError && button.dataset.clientId === clientId) {
                const currentStatus = document.getElementById(
                    "admin-client-minimum-waiver-status"
                );

                if (currentStatus) {
                    currentStatus.textContent = saveError;
                }
            }
        }
    }
});
