// ========================================
// SUPABASE
// ========================================
//
// Use persistent browser storage so the
// authenticated session survives:
//
// - normal page navigation
// - closing Safari
// - closing the installed PWA
// - reopening Paws in Stride later
//
// We never store the user's password.
// Supabase stores and refreshes the auth
// session tokens.
// ========================================

const SUPABASE_URL =
    "https://xyhndwopvlmnxjkthtkl.supabase.co";


const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_U3OIYatZuBUe8Y6Vq0DS2w_IMacau2j";


const supabaseClient =
    supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {

                persistSession:
                    true,

                autoRefreshToken:
                    true,

                detectSessionInUrl:
                    true,

                storage:
                    window.localStorage

            }
        }
    );


// ========================================
// CONSTANTS
// ========================================

const DEFAULT_PET_AVATAR =
    "./assets/default-pet-avatar.webp";

const PET_PHOTO_BUCKET =
    "pet-photos";

const PROFILE_PHOTO_BUCKET =
    "profile-photos";

const VISIT_MEDIA_BUCKET =
    "visit-media";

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
// USER INPUT FORMATTING
// ========================================

function normalizeInputSpacing(
    value
) {

    return String(
        value || ""
    )
        .trim()
        .replace(
            /\s+/g,
            " "
        );

}


// ========================================
// CAPITALIZE NAME WORD
// ========================================

function capitalizeNameWord(
    word
) {

    const lowerWord =
        String(
            word || ""
        ).toLowerCase();


    if (!lowerWord) {

        return "";

    }


    return lowerWord
        .split("-")
        .map(
            hyphenPart =>
                hyphenPart
                    .split("'")
                    .map(
                        apostrophePart => {

                            if (
                                !apostrophePart
                            ) {

                                return "";

                            }


                            let formatted =
                                apostrophePart
                                    .charAt(0)
                                    .toUpperCase() +
                                apostrophePart
                                    .slice(1);


                            // ========================================
                            // COMMON MC NAME FORMATTING
                            // ========================================

                            if (
                                /^Mc[a-z]/.test(
                                    formatted
                                )
                            ) {

                                formatted =
                                    formatted.slice(
                                        0,
                                        2
                                    ) +
                                    formatted
                                        .charAt(2)
                                        .toUpperCase() +
                                    formatted.slice(
                                        3
                                    );

                            }


                            return formatted;

                        }
                    )
                    .join("'")
        )
        .join("-");

}


// ========================================
// FORMAT PERSON / PET NAME
// ========================================

function formatProperName(
    value
) {

    const cleaned =
        normalizeInputSpacing(
            value
        );


    if (!cleaned) {

        return "";

    }


    return cleaned
        .split(" ")
        .map(
            capitalizeNameWord
        )
        .join(" ");

}


// ========================================
// FORMAT CITY
// ========================================

function formatCityName(
    value
) {

    return formatProperName(
        value
    );

}


// ========================================
// FORMAT STATE
// ========================================

function formatStateAbbreviation(
    value
) {

    return normalizeInputSpacing(
        value
    ).toUpperCase();

}


// ========================================
// FORMAT STREET ADDRESS
// ========================================

function formatStreetAddress(
    value
) {

    const cleaned =
        normalizeInputSpacing(
            value
        );


    if (!cleaned) {

        return "";

    }


    const uppercaseTokens =
        new Set([
            "N",
            "S",
            "E",
            "W",
            "NE",
            "NW",
            "SE",
            "SW",
            "FM",
            "RR",
            "US"
        ]);


    return cleaned
        .split(" ")
        .map(
            word => {

                const upperWord =
                    word.toUpperCase();


                if (
                    uppercaseTokens.has(
                        upperWord
                    )
                ) {

                    return upperWord;

                }


                return capitalizeNameWord(
                    word
                );

            }
        )
        .join(" ");

}


// ========================================
// FORMAT ADDRESS LINE 2
// ========================================

function formatAddressLine2(
    value
) {

    return formatStreetAddress(
        value
    );

}

// ========================================
// STATE
// ========================================

let currentUser = null;

let currentProfile = null;

let currentHousehold = null;

let currentPropertyAccess = null;

let currentPets = [];

let currentVisits = [];

let currentVisitPets = [];

let activeClientVisitReportId =
    null;


// ========================================
// BOOKING SELECTION STATE
// ========================================
//
// selectedVisits is the NEW source of truth.
//
// Each entry will look like:
//
// {
//     date: "2026-09-15",
//     timeWindow: "7:00 AM - 10:00 AM"
// }
//
// selectedDates is temporarily retained because
// some existing pricing, capacity, and weekly
// validation code still expects an array of dates.
// We will keep it synchronized while migrating.
// ========================================

let selectedVisits = [];

let selectedDates = [];


let selectedUpcomingDate = null;

let editingPet = null;

let pendingPetPhotoFile = null;

let pendingClientPhotoFile = null;

let petPhotoPreviewObjectUrl = null;

let clientPhotoPreviewObjectUrl = null;

const petPhotoUrlCache =
    new Map();

const profilePhotoUrlCache =
    new Map();


const now =
    new Date();


let calendarYear =
    now.getFullYear();

let calendarMonth =
    now.getMonth();


let upcomingCalendarYear =
    now.getFullYear();

let upcomingCalendarMonth =
    now.getMonth();


// ========================================
// SERVICE CONFIG
// ========================================


// ========================================
// SERVICE CONFIG
// ========================================

const TIME_WINDOWS = [

    {
        value: "7:00 AM - 10:00 AM",
        label: "7:00 AM – 10:00 AM",
        surchargeType: null
    },

    {
        value: "10:00 AM - 12:00 PM",
        label: "10:00 AM – 12:00 PM",
        surchargeType: null
    },

    {
        value: "12:00 PM - 2:00 PM",
        label: "12:00 PM – 2:00 PM",
        surchargeType: null
    },

    {
        value: "2:00 PM - 4:00 PM",
        label: "2:00 PM – 4:00 PM",
        surchargeType: null
    },

    {
        value: "4:00 PM - 6:00 PM",
        label: "4:00 PM – 6:00 PM",
        surchargeType: null
    },

    {
        value: "6:00 PM - 8:00 PM",
        label: "6:00 PM – 8:00 PM",
        surchargeType: "after_6_fee"
    },

    {
        value: "8:00 PM - 10:00 PM",
        label: "8:00 PM – 10:00 PM",
        surchargeType: "after_8_fee"
    }

];


const SERVICE_CONFIG = {

    "Dog Walking": {

        minimumPerWeek: 3,

        optionLabel: "Duration",

        databaseServiceType:
            "dog_walking",

        options: [

            {
                value: "15 Minutes",
                databaseOption:
                    "15_min"
            },

            {
                value: "30 Minutes",
                databaseOption:
                    "30_min"
            },

            {
                value: "60 Minutes",
                databaseOption:
                    "60_min"
            }

        ]

    },


    "Drop-In Visit": {

        minimumPerWeek: 3,

        optionLabel: "Duration",

        databaseServiceType:
            "drop_in",

        options: [

            {
                value: "15 Minutes",
                databaseOption:
                    "15_min"
            },

            {
                value: "30 Minutes",
                databaseOption:
                    "30_min"
            },

            {
                value: "60 Minutes",
                databaseOption:
                    "60_min"
            }

        ]

    },


    "Pet Sitting": {

        minimumPerWeek: 0,

        optionLabel: "Package",

        databaseServiceType:
            "pet_sitting",

        options: [

            {
                value:
                    "Basic Sit - 4 Hours",

                databaseOption:
                    "basic_4_hour",

                timeBlocks: [
                    "7:00 AM - 11:00 AM",
                    "11:00 AM - 3:00 PM",
                    "3:00 PM - 7:00 PM",
                    "7:00 PM - 11:00 PM"
                ]
            },

            {
                value:
                    "Standard Sit - 8 Hours",

                databaseOption:
                    "standard_8_hour",

                timeBlocks: [
                    "7:00 AM - 3:00 PM",
                    "3:00 PM - 11:00 PM"
                ]
            },

            {
                value: "Overnight Sit - 12 Hours",
                databaseOption: "overnight_12_hour",
                timeBlocks: [
                    "8:00 PM - 8:00 AM",
                    "9:00 PM - 9:00 AM"
                ]
            },

            {
                value:
                    "VIP Sit - 12 Hours",

                databaseOption:
                    "vip_12_hour",

                timeBlocks: [
                    "7:00 AM - 7:00 PM",
                    "11:00 AM - 11:00 PM"
                ]
            }

        ]

    },


    "Dog Boarding": {

        boarding: true,

        databaseServiceType:
            "dog_boarding",

        databaseOption:
            "vip_overnight"

    }

};


// ========================================
// CLIENT SERVICE PRICING
// ========================================

let currentServicePrices =
    [];


async function loadMyServicePrices() {

    const {
        data,
        error
    } =
        await supabaseClient
            .rpc(
                "get_my_service_prices"
            );


    if (error) {

        console.error(
            "Service pricing error:",
            error
        );

        throw error;

    }


    currentServicePrices =
        data || [];


    console.log(
        "Loaded client service pricing:",
        currentServicePrices.length
    );


    return currentServicePrices;

}


function getServicePrice(
    serviceType,
    serviceOption = null
) {

    const config =
        SERVICE_CONFIG[
            serviceType
        ];


    if (!config) {
        return null;
    }


    const databaseServiceType =
        config.databaseServiceType;


    let databaseOption =
        null;


    if (
        serviceType ===
        "Dog Boarding"
    ) {

        databaseOption =
            config.databaseOption;

    } else {

        const option =
            config.options.find(
                item =>
                    item.value ===
                    serviceOption
            );


        databaseOption =
            option?.databaseOption ||
            null;

    }


    if (
        !databaseServiceType ||
        !databaseOption
    ) {
        return null;
    }


    return (
        currentServicePrices.find(
            price =>
                price.service_type ===
                    databaseServiceType &&
                price.service_option ===
                    databaseOption
        ) ||
        null
    );

}


// ========================================
// SHORT LABELS FOR THE DROPDOWNS
// ========================================
// The iPhone's pop-up menu is narrow, so long labels like
// "6:00 PM – 8:00 PM (+$5.00)" wrapped onto two lines while
// shorter ones didn't. Short labels keep every line on one row.
// The saved values don't change, only what the menu shows.
// ========================================

function formatShortPrice(value) {

    const amount =
        Number(value || 0);

    return Number.isInteger(amount)
        ? String(amount)
        : amount.toFixed(2);

}

function shortTimeWindowLabel(label) {

    const match =
        String(label || "").match(
            /(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
        );

    if (!match) {
        return label;
    }

    const start =
        match[1] + (match[2] === "00" ? "" : `:${match[2]}`);

    const end =
        match[4] + (match[5] === "00" ? "" : `:${match[5]}`);

    const startHalf =
        match[3].toUpperCase();

    const endHalf =
        match[6].toUpperCase();

        // A morning window that ends at noon reads "10 – 12 PM".
    const endsAtNoon =
        startHalf === "AM" &&
        endHalf === "PM" &&
        Number(match[4]) === 12;

    return startHalf === endHalf || endsAtNoon
        ? `${start} – ${end} ${endHalf}`
        : `${start} ${startHalf} – ${end} ${endHalf}`;

}

function getTimeWindowStartMinutes(timeWindow) {

    const match =
        String(timeWindow || "").match(
            /(\d{1,2}):(\d{2})\s*(AM|PM)/i
        );

    if (!match) {
        return Number.MAX_SAFE_INTEGER;
    }

    const hour =
        Number(match[1]) % 12 +
        (match[3].toUpperCase() === "PM" ? 12 : 0);

    return hour * 60 + Number(match[2]);

}

function formatServicePrice(
    value
) {

    return Number(
        value || 0
    ).toFixed(2);

}


// ========================================
// PERMANENT HOLIDAY DISPLAY ENGINE
// ========================================
//
// IMPORTANT:
// This mirrors the permanent Supabase holiday
// engine so the client can SEE holiday pricing
// before submitting.
//
// Supabase create_service_booking() remains
// authoritative for the actual stored price.
// ========================================

function getNthWeekdayOfMonth(
    year,
    monthIndex,
    weekday,
    occurrence
) {

    const firstDay =
        new Date(
            year,
            monthIndex,
            1
        );


    const firstWeekday =
        firstDay.getDay();


    const offset =
        (
            weekday -
            firstWeekday +
            7
        ) % 7;


    return (
        1 +
        offset +
        (
            (occurrence - 1) *
            7
        )
    );

}


function getLastWeekdayOfMonth(
    year,
    monthIndex,
    weekday
) {

    const lastDay =
        new Date(
            year,
            monthIndex + 1,
            0
        );


    const offset =
        (
            lastDay.getDay() -
            weekday +
            7
        ) % 7;


    return (
        lastDay.getDate() -
        offset
    );

}


function getServiceHolidayName(
    dateString
) {

    if (!dateString) {
        return null;
    }


    const [
        yearString,
        monthString,
        dayString
    ] =
        dateString.split("-");


    const year =
        Number(
            yearString
        );


    const month =
        Number(
            monthString
        );


    const day =
        Number(
            dayString
        );


    if (
        !year ||
        !month ||
        !day
    ) {
        return null;
    }


    // ========================================
    // FIXED-DATE HOLIDAYS
    // ========================================

    if (
        month === 1 &&
        day === 1
    ) {
        return "New Year's Day";
    }


    if (
        month === 6 &&
        day === 19
    ) {
        return "Juneteenth";
    }


    if (
        month === 7 &&
        day === 4
    ) {
        return "Independence Day";
    }


    if (
        month === 11 &&
        day === 11
    ) {
        return "Veterans Day";
    }


    if (
        month === 12 &&
        day === 24
    ) {
        return "Christmas Eve";
    }


    if (
        month === 12 &&
        day === 25
    ) {
        return "Christmas Day";
    }


    if (
        month === 12 &&
        day === 31
    ) {
        return "New Year's Eve";
    }


    // ========================================
    // MLK DAY
    // THIRD MONDAY IN JANUARY
    // ========================================

    if (
        month === 1 &&
        day ===
            getNthWeekdayOfMonth(
                year,
                0,
                1,
                3
            )
    ) {
        return "Martin Luther King Jr. Day";
    }


    // ========================================
    // PRESIDENTS DAY
    // THIRD MONDAY IN FEBRUARY
    // ========================================

    if (
        month === 2 &&
        day ===
            getNthWeekdayOfMonth(
                year,
                1,
                1,
                3
            )
    ) {
        return "Presidents Day";
    }


    // ========================================
    // MEMORIAL DAY
    // LAST MONDAY IN MAY
    // ========================================

    if (
        month === 5 &&
        day ===
            getLastWeekdayOfMonth(
                year,
                4,
                1
            )
    ) {
        return "Memorial Day";
    }


    // ========================================
    // LABOR DAY
    // FIRST MONDAY IN SEPTEMBER
    // ========================================

    if (
        month === 9 &&
        day ===
            getNthWeekdayOfMonth(
                year,
                8,
                1,
                1
            )
    ) {
        return "Labor Day";
    }


    // ========================================
    // COLUMBUS DAY
    // SECOND MONDAY IN OCTOBER
    // ========================================

    if (
        month === 10 &&
        day ===
            getNthWeekdayOfMonth(
                year,
                9,
                1,
                2
            )
    ) {
        return "Columbus Day";
    }


    // ========================================
    // THANKSGIVING
    // FOURTH THURSDAY IN NOVEMBER
    // ========================================

    if (
        month === 11 &&
        day ===
            getNthWeekdayOfMonth(
                year,
                10,
                4,
                4
            )
    ) {
        return "Thanksgiving Day";
    }


    return null;

}


function isServiceHoliday(
    dateString
) {

    return Boolean(
        getServiceHolidayName(
            dateString
        )
    );

}

// ========================================
// LOGIN
// ========================================

const loginForm =
    document.getElementById(
        "login-form"
    );


const loginEmailInput =
    document.getElementById(
        "email"
    );


const loginPasswordInput =
    document.getElementById(
        "password"
    );


const loginPasswordToggle =
    document.getElementById(
        "login-password-toggle"
    );


// ========================================
// LOGIN PASSWORD SHOW / HIDE
// ========================================

loginPasswordToggle
    ?.addEventListener(
        "click",
        () => {

            if (
                !loginPasswordInput
            ) {
                return;
            }


            const passwordIsHidden =
                loginPasswordInput.type ===
                "password";


            loginPasswordInput.type =
                passwordIsHidden
                    ? "text"
                    : "password";


            loginPasswordToggle.textContent =
                passwordIsHidden
                    ? "Hide"
                    : "Show";


            loginPasswordToggle.setAttribute(
                "aria-label",
                passwordIsHidden
                    ? "Hide password"
                    : "Show password"
            );


            loginPasswordInput.focus({
                preventScroll: true
            });

        }
    );


if (loginForm) {

    loginForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            const message =
                document.getElementById(
                    "login-message"
                );


            const email =
                loginEmailInput
                    ?.value
                    .trim()
                    .toLowerCase() || "";


            const password =
                loginPasswordInput
                    ?.value || "";


            // ========================================
            // LOGIN EMAIL VALIDATION
            // ========================================

            if (
                !email ||
                !loginEmailInput.checkValidity()
            ) {

                message.textContent = "";
            if (window.PisFormErrors) window.PisFormErrors.show(loginEmailInput, email ? "Enter a full email address, like name@example.com." : "Enter your email address.");
            else { message.textContent = "Please enter a valid email address."; loginEmailInput.focus(); }
            return;

            }


            // ========================================
            // LOGIN PASSWORD VALIDATION
            // ========================================

            if (!password) {

                message.textContent = "";
            if (window.PisFormErrors) window.PisFormErrors.show(loginPasswordInput, "Enter your password.");
            else { message.textContent = "Please enter your password."; loginPasswordInput.focus(); }
            return;

            }


            message.textContent =
                "Signing in...";


            const {
                data,
                error
            } =
                await supabaseClient
                    .auth
                    .signInWithPassword({
                        email,
                        password
                    });


            if (error) {

                console.error(
                    "Login error:",
                    error
                );


                message.textContent = "";
                if (window.PisFormErrors) {
                    window.PisFormErrors.show(loginPasswordInput, "That email and password don't match. Try again, or tap Forgot Password?");
                } else {
                    message.textContent = "Incorrect email or password.";
                }

                // a Face ID sign-in with an old saved password clears it (native-faceid.js)
                window.PisFaceId?.loginFailed?.();
                window.PisHaptics?.error();

                return;

            }


            if (!data.session) {

                message.textContent =
                    "Login succeeded, but no session was created.";

                return;

            }


            // ========================================
            // LOAD SIGNED-IN USER'S PROFILE
            // ========================================

            const {
                data: loginProfile,
                error: loginProfileError
            } =
                await supabaseClient
                    .from("profiles")
                    .select(
                        "id, email, role"
                    )
                    .eq(
                        "id",
                        data.session.user.id
                    )
                    .single();


            if (loginProfileError) {

                console.error(
                    "Login role lookup error:",
                    loginProfileError
                );


                message.textContent =
                    "We signed you in, but couldn't load your account role.";

                return;

            }


            const role =
                String(
                    loginProfile?.role || ""
                )
                    .trim()
                    .toLowerCase();

            // a new sign-in starts on Home: "pick up where you left off" is only for reopening the app
            // while still signed in, not for coming back after Log Out
            for (const key of ["pis-client-last-view", "pis-admin-last-view"]) {
                try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
            }

            // iPhone app: offer Face ID for next time (native-faceid.js)
            try {
                await window.PisFaceId?.afterPasswordLogin?.({ email, password });
            } catch (faceIdError) {
                console.warn("Face ID offer skipped:", faceIdError);
            }


            // ========================================
            // ADMIN ROUTING
            // ========================================
            
            if (
                role ===
                    "admin" ||
                role ===
                    "employee"
            ) {
                // ========================================
                // REMEMBER ADMIN DEVICE
                // ========================================
                //
                // Allows the installed PWA to recognize
                // this device as an admin device even
                // when it later launches without internet.
                // ========================================
            
                window.localStorage.setItem(
                    "paws-in-stride-admin-device",
                    "true"
                );
            
            
                window.location.replace(
                    "./admin.html"
                );
            
            
                return;
            
            }

            // ========================================
            // CLIENT ROUTING
            // ========================================

            window.location.replace(
                "./dashboard.html"
            );

        }
    );

}

// ========================================
// FORGOT PASSWORD
// ========================================

const forgotPasswordForm =
    document.getElementById(
        "forgot-password-form"
    );


if (forgotPasswordForm) {

    forgotPasswordForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            const emailField =
                document.getElementById(
                    "forgot-password-email"
                );


            const message =
                document.getElementById(
                    "forgot-password-message"
                );


            const submitButton =
                document.getElementById(
                    "forgot-password-submit"
                );


            const email =
                String(
                    emailField?.value ||
                    ""
                )
                    .trim()
                    .toLowerCase();


            message.textContent =
                "";


            // ========================================
            // EMAIL VALIDATION
            // ========================================

            const emailPattern =
                /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;


            if (
                !emailPattern.test(
                    email
                )
            ) {

                if (window.PisFormErrors) {
                window.PisFormErrors.show(emailField, email ? "Enter a full email address, like name@example.com." : "Enter the email address you signed up with.");
            } else {
                emailField.focus();
                emailField.style.borderColor = "#dc3545";
                emailField.style.boxShadow = "0 0 0 3px rgba(220, 53, 69, 0.14)";
            }
            return;

            }


            emailField.style.borderColor =
                "";

            emailField.style.boxShadow =
                "";


            submitButton.disabled =
                true;


            submitButton.textContent =
                "Sending...";


            try {

                // ========================================
                // SEND SUPABASE RESET EMAIL
                // ========================================

                const resetRedirectUrl =
                    `${window.location.origin}/portal/reset-password.html`;


                const {
                    error
                } =
                    await supabaseClient
                        .auth
                        .resetPasswordForEmail(
                            email,
                            {
                                redirectTo:
                                    resetRedirectUrl
                            }
                        );


                if (error) {

                    throw error;

                }


                // ========================================
                // SUCCESS
                // ========================================

                message.textContent =
                    "If an account exists for that email, we've sent a password reset link. Check your inbox and spam folder.";


                emailField.value =
                    "";


                submitButton.textContent =
                    "Reset Link Sent";

            }
            catch (error) {

                console.error(
                    "Password reset request error:",
                    error
                );


                message.textContent =
                    "We couldn't send the reset link right now. Please try again.";


                submitButton.disabled =
                    false;


                submitButton.textContent =
                    "Send Reset Link";

            }

        }
    );


    // ========================================
    // CLEAR EMAIL ERROR WHILE TYPING
    // ========================================

    const forgotPasswordEmailField =
        document.getElementById(
            "forgot-password-email"
        );


    forgotPasswordEmailField?.addEventListener(
        "input",
        () => {

            forgotPasswordEmailField
                .style
                .borderColor =
                    "";


            forgotPasswordEmailField
                .style
                .boxShadow =
                    "";

        }
    );

}

// ========================================
// RESET PASSWORD
// ========================================

const resetPasswordForm =
    document.getElementById(
        "reset-password-form"
    );


if (resetPasswordForm) {

    const resetPasswordMessage =
        document.getElementById(
            "reset-password-message"
        );


    const resetPasswordLoginLink =
        document.getElementById(
            "reset-password-login-link"
        );


    const resetNewPasswordField =
        document.getElementById(
            "reset-new-password"
        );


    const resetConfirmPasswordField =
        document.getElementById(
            "reset-confirm-password"
        );


    const resetPasswordSubmit =
        document.getElementById(
            "reset-password-submit"
        );


    let passwordRecoveryReady =
        false;


    // ========================================
    // RESET FIELD ERROR
    // ========================================

    function clearResetPasswordFieldError(
        field
    ) {

        if (!field) {
            return;
        }


        field.style.borderColor =
            "";


        field.style.boxShadow =
            "";

    }


    // ========================================
    // SHOW FIELD ERROR
    // ========================================

    function showResetPasswordFieldError(
        field
    ) {

        if (!field) {
            return;
        }


        field.style.borderColor =
            "#dc3545";


        field.style.boxShadow =
            "0 0 0 3px rgba(220, 53, 69, 0.14)";


        field.focus();

    }


    // ========================================
    // ENABLE RESET FORM
    // ========================================

    function enablePasswordRecoveryForm() {

        passwordRecoveryReady =
            true;


        resetPasswordForm.style.display =
            "";


        resetPasswordMessage.textContent =
            "";


        resetPasswordLoginLink.style.display =
            "none";

    }


    // ========================================
    // INVALID OR EXPIRED LINK
    // ========================================

    function showInvalidRecoveryLink() {

        passwordRecoveryReady =
            false;


        resetPasswordForm.style.display =
            "none";


        resetPasswordMessage.textContent =
            "This password reset link is invalid or has expired. Please request a new reset link.";


        resetPasswordLoginLink.style.display =
            "";

    }


    // ========================================
    // WATCH SUPABASE AUTH RECOVERY
    // ========================================

    const {
        data: resetAuthListener
    } =
        supabaseClient
            .auth
            .onAuthStateChange(
                (
                    event,
                    session
                ) => {

                    if (
                        event ===
                            "PASSWORD_RECOVERY" &&
                        session
                    ) {

                        enablePasswordRecoveryForm();

                    }

                }
            );


    // ========================================
    // CHECK RECOVERY SESSION
    // ========================================

    async function initializePasswordRecovery() {

        try {

            const {
                data,
                error
            } =
                await supabaseClient
                    .auth
                    .getSession();


            if (error) {

                console.error(
                    "Password recovery session error:",
                    error
                );


                showInvalidRecoveryLink();

                return;

            }


            if (
                data?.session
            ) {

                enablePasswordRecoveryForm();

                return;

            }


            /*
             * Give Supabase a moment to process the
             * recovery information from the URL.
             */

            window.setTimeout(
                () => {

                    if (
                        !passwordRecoveryReady
                    ) {

                        showInvalidRecoveryLink();

                    }

                },
                1500
            );

        }
        catch (error) {

            console.error(
                "Password recovery initialization error:",
                error
            );


            showInvalidRecoveryLink();

        }

    }


    initializePasswordRecovery();


    // ========================================
    // PASSWORD FIELD LISTENERS
    // ========================================

    resetNewPasswordField
        ?.addEventListener(
            "input",
            () => {

                clearResetPasswordFieldError(
                    resetNewPasswordField
                );

            }
        );


    resetConfirmPasswordField
        ?.addEventListener(
            "input",
            () => {

                clearResetPasswordFieldError(
                    resetConfirmPasswordField
                );

            }
        );


    // ========================================
    // NEW PASSWORD SHOW / HIDE
    // ========================================

    const resetNewPasswordToggle =
        document.getElementById(
            "reset-new-password-toggle"
        );


    resetNewPasswordToggle
        ?.addEventListener(
            "click",
            () => {

                const showing =
                    resetNewPasswordField
                        .type ===
                    "text";


                resetNewPasswordField.type =
                    showing
                        ? "password"
                        : "text";


                resetNewPasswordToggle
                    .textContent =
                        showing
                            ? "Show"
                            : "Hide";


                resetNewPasswordToggle
                    .setAttribute(
                        "aria-label",
                        showing
                            ? "Show new password"
                            : "Hide new password"
                    );

            }
        );


    // ========================================
    // CONFIRM PASSWORD SHOW / HIDE
    // ========================================

    const resetConfirmPasswordToggle =
        document.getElementById(
            "reset-confirm-password-toggle"
        );


    resetConfirmPasswordToggle
        ?.addEventListener(
            "click",
            () => {

                const showing =
                    resetConfirmPasswordField
                        .type ===
                    "text";


                resetConfirmPasswordField.type =
                    showing
                        ? "password"
                        : "text";


                resetConfirmPasswordToggle
                    .textContent =
                        showing
                            ? "Show"
                            : "Hide";


                resetConfirmPasswordToggle
                    .setAttribute(
                        "aria-label",
                        showing
                            ? "Show confirmed password"
                            : "Hide confirmed password"
                    );

            }
        );


    // ========================================
    // SAVE NEW PASSWORD
    // ========================================

    resetPasswordForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            resetPasswordMessage.textContent =
                "";


            clearResetPasswordFieldError(
                resetNewPasswordField
            );


            clearResetPasswordFieldError(
                resetConfirmPasswordField
            );


            if (
                !passwordRecoveryReady
            ) {

                showInvalidRecoveryLink();

                return;

            }


            const newPassword =
                String(
                    resetNewPasswordField
                        ?.value ||
                    ""
                );


            const confirmPassword =
                String(
                    resetConfirmPasswordField
                        ?.value ||
                    ""
                );


            // ========================================
            // PASSWORD LENGTH
            // ========================================

            if (
                newPassword.length <
                8
            ) {

                if (window.PisFormErrors) {
                    resetPasswordMessage.textContent = "";
                    window.PisFormErrors.show(resetNewPasswordField, "Use at least 8 characters.");
                } else {
                    showResetPasswordFieldError(resetNewPasswordField);
                    resetPasswordMessage.textContent = "Your password must be at least 8 characters.";
                }
                return;

            }


            // ========================================
            // PASSWORD MATCH
            // ========================================

            if (
                newPassword !==
                confirmPassword
            ) {

                if (window.PisFormErrors) {
                    resetPasswordMessage.textContent = "";
                    window.PisFormErrors.show(resetConfirmPasswordField, "The two passwords don't match.");
                } else {
                    showResetPasswordFieldError(resetConfirmPasswordField);
                    resetPasswordMessage.textContent = "The passwords do not match.";
                }

                return;

            }


            // ========================================
            // UPDATE BUTTON
            // ========================================

            resetPasswordSubmit.disabled =
                true;


            resetPasswordSubmit.textContent =
                "Updating...";


            try {

                // ========================================
                // UPDATE PASSWORD IN SUPABASE
                // ========================================

                const {
                    error
                } =
                    await supabaseClient
                        .auth
                        .updateUser({

                            password:
                                newPassword

                        });


                if (error) {

                    throw error;

                }


                // ========================================
                // SUCCESS
                // ========================================
                
                const resetPasswordContent =
                    document.getElementById(
                        "reset-password-content"
                    );
                
                
                const resetPasswordSuccess =
                    document.getElementById(
                        "reset-password-success"
                    );
                
                
                resetPasswordContent.style.display =
                    "none";
                
                
                resetPasswordSuccess.hidden =
                    false;


                // ========================================
                // SIGN OUT RECOVERY SESSION
                // ========================================

                const {
                    error: signOutError
                } =
                    await supabaseClient
                        .auth
                        .signOut();


                if (signOutError) {

                    console.warn(
                        "Recovery session sign-out error:",
                        signOutError
                    );

                }

            }
            catch (error) {

                console.error(
                    "Password update error:",
                    error
                );


                resetPasswordMessage.textContent =
                    "We couldn't update your password. Your reset link may have expired. Please request a new one.";


                resetPasswordSubmit.disabled =
                    false;


                resetPasswordSubmit.textContent =
                    "Update Password";

            }

        }
    );


    // ========================================
    // CLEAN UP AUTH LISTENER
    // ========================================

    window.addEventListener(
        "beforeunload",
        () => {

            resetAuthListener
                ?.subscription
                ?.unsubscribe();

        }
    );

}

// ========================================
// INSTANT START FROM THIS DEVICE'S SAVED COPY
// ========================================
//
// Phones often close the portal in the background. Instead of a
// loading screen on every return, show the last saved copy right
// away, then refresh everything from the server in the background.
// ========================================

const CLIENT_FAST_START_KEY =
    "paws-in-stride-client-fast-start";

const CLIENT_FAST_START_MAX_AGE_MS =
    7 * 24 * 60 * 60 * 1000;

function saveClientFastStart() {
    if (!currentUser?.id || !currentProfile) return;
    const role = String(currentProfile.role || "").trim().toLowerCase();
    if (role === "admin" || role === "employee") return;

    const snapshot = {
        user_id: currentUser.id,
        saved_at: new Date().toISOString(),
        profile: currentProfile,
        household: currentHousehold,
        propertyAccess: currentPropertyAccess,
        pets: currentPets,
        visits: currentVisits,
        visitPets: currentVisitPets,
        petStats: currentPetStats instanceof Map ? Array.from(currentPetStats.entries()) : [],
        boarding: clientBoardingData.userId === currentUser.id && clientBoardingData.loaded
            ? { stays: clientBoardingData.stays, latest: clientBoardingData.latest }
            : null
    };

    try {
        localStorage.setItem(CLIENT_FAST_START_KEY, JSON.stringify(snapshot));
    } catch (error) {
        // Too big for this device: save it without the extras.
        try {
            snapshot.petStats = [];
            snapshot.boarding = null;
            localStorage.setItem(CLIENT_FAST_START_KEY, JSON.stringify(snapshot));
        } catch (secondError) {
            console.warn("Instant start copy not saved:", secondError);
            try { localStorage.removeItem(CLIENT_FAST_START_KEY); } catch (e) { /* ignore */ }
        }
    }
}

function clearClientFastStart() {
    try {
        localStorage.removeItem(CLIENT_FAST_START_KEY);
        localStorage.removeItem("pis-client-last-view");
        // the saved Home card and review answer belong to this account too
        ["pis-star-card", "pis-star-photo", "pis-star-urls", "pis-review-claim", "pis-walks-done", "pis-pet-urls", "pis-cp-faces", "pis-cp-me-face"].forEach(key => localStorage.removeItem(key));
    } catch (error) { /* ignore */ }
}

function readStoredPortalUser() {
    try {
        const stored = JSON.parse(
            localStorage.getItem("sb-xyhndwopvlmnxjkthtkl-auth-token") || "null"
        );
        const user = stored?.user || stored?.currentSession?.user || null;
        return user?.id ? user : null;
    } catch (error) {
        return null;
    }
}

async function fastStartClientFromCache() {
    // Let the rest of portal.js finish loading first.
    await null;

    const dashboardContent = document.getElementById("dashboard-content");
    const loading = document.getElementById("loading");
    if (!dashboardContent || !loading) return false;

    try {
        const snapshot = JSON.parse(localStorage.getItem(CLIENT_FAST_START_KEY) || "null");
        if (
            !snapshot?.user_id ||
            !snapshot.profile ||
            !Array.isArray(snapshot.visits) ||
            Date.now() - Date.parse(snapshot.saved_at || 0) > CLIENT_FAST_START_MAX_AGE_MS
        ) {
            return false;
        }

        const role = String(snapshot.profile.role || "").trim().toLowerCase();
        if (role === "admin" || role === "employee") return false;

        // Read who is signed in straight from this phone. Asking
        // Supabase can wait on the internet to renew the login (it
        // expires every hour), which would bring the loading screen
        // back. The background refresh still checks it properly and
        // sends anyone signed out to the login page.
        const storedUser = readStoredPortalUser();
        if (!storedUser || storedUser.id !== snapshot.user_id) return false;
        const session = { user: storedUser };

        const list = value => (Array.isArray(value) ? value : []);
        currentUser = session.user;
        currentProfile = snapshot.profile;
        currentHousehold = snapshot.household || null;
        currentPropertyAccess = snapshot.propertyAccess || null;
        currentPets = list(snapshot.pets);
        currentVisits = snapshot.visits;
        currentVisitPets = list(snapshot.visitPets);
        currentPetStats = new Map(list(snapshot.petStats));

        if (snapshot.boarding) {
            clientBoardingData.userId = currentUser.id;
            clientBoardingData.stays = list(snapshot.boarding.stays);
            clientBoardingData.latest = snapshot.boarding.latest || null;
            clientBoardingData.loaded = true;
            clientBoardingData.error = null;
            clientBoardingData.loadedAt = Date.now();
        }

        // One broken section shouldn't block the rest of the screen.
        const safely = (label, work) => {
            try {
                const result = work();
                if (result && typeof result.catch === "function") {
                    result.catch(error => console.warn(`Instant start: ${label}`, error));
                }
            } catch (error) {
                console.warn(`Instant start: ${label}`, error);
            }
        };

        const welcomeName = document.getElementById("welcome-name");
        if (welcomeName) {
            welcomeName.textContent = `Welcome, ${currentProfile.full_name || "Client"}`;
        }

        safely("household", () => renderHousehold());
        safely("pets", () => renderPets());
        safely("booking pets", () => { populateBookingPets(); renderAdditionalPets(); });

        if (!selectedUpcomingDate) {
            const today = getLocalDateString();
            const hasToday = currentVisits.some(visit => visit.visit_date === today);
            const firstFutureVisit = currentVisits.find(visit => visit.visit_date > today);
            const startingDate = hasToday || !firstFutureVisit ? today : firstFutureVisit.visit_date;
            const startDate = parseLocalDate(startingDate);
            upcomingCalendarYear = startDate.getFullYear();
            upcomingCalendarMonth = startDate.getMonth();
            selectedUpcomingDate = startingDate;
        }

        safely("upcoming calendar", () => renderUpcomingCalendar());
        safely("upcoming services", () => renderSelectedUpcomingServices());
        safely("booking calendar", () => renderBookingCalendar());

        loading.style.display = "none";
        dashboardContent.style.display = "block";

        if (window.matchMedia("(max-width: 700px)").matches) {
            safely("home screen", () => {
                setMobileAppScreen("home");
                setActiveMobileAppTab("home");
            });
        } else {
            safely("home", () => renderMobileHomeDashboard());
        }

        console.log("Portal shown instantly from saved copy:", snapshot.saved_at);
        return true;
    } catch (error) {
        console.warn("Instant start skipped:", error);
        return false;
    }
}

// ========================================
// DASHBOARD
// ========================================

async function loadDashboard(options = {}) {

    // background = the screen is already showing this phone's saved
    // copy (instant start); this run only refreshes it from the server.
    const background =
        Boolean(options.background);


    // ========================================
    // OFFLINE ADMIN DEVICE ROUTING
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
            "Offline admin device detected. Opening cached admin portal."
        );


        window.location.replace(
            "./admin.html"
        );


        return;

    }
    
    const dashboardContent =
        document.getElementById(
            "dashboard-content"
        );


    const loading =
        document.getElementById(
            "loading"
        );


    if (!dashboardContent) {
        return;
    }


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
            "Session error:",
            sessionError
        );


        loading.textContent =
            "There was a problem loading your login session.";

        return;

    }


    if (!session) {

        window.location.href =
            "./login.html";

        return;

    }


    currentUser =
        session.user;


    // PROFILE

    const {
        data: profile,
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


    if (profileError) {

        console.error(
            "Profile error:",
            profileError
        );


        loading.textContent = "We couldn't load your client profile."; loading.dataset.pisTone = "error";

        return;

    }


    currentProfile =
        profile;


    // ========================================
    // ADMIN REDIRECT
    // ========================================

    const currentRole =
        String(
            currentProfile?.role || ""
        )
            .trim()
            .toLowerCase();


    if (
        currentRole ===
            "admin" ||
        currentRole ===
            "employee"
    ) {
        window.location.replace(
            "./admin.html"
        );

        return;

    }


    // HOUSEHOLD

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
            "Household error:",
            householdError
        );

    }


    currentHousehold =
        household || null;


    // PROPERTY ACCESS

    const {
        data: propertyAccess,
        error: propertyAccessError
    } =
        await supabaseClient
            .from("property_access")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .maybeSingle();


    if (propertyAccessError) {

        console.error(
            "Property access error:",
            propertyAccessError
        );

    }


    currentPropertyAccess =
        propertyAccess || null;


    // PETS
    
    const {
        data: pets,
        error: petsError
    } =
        await supabaseClient
            .from("pets")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .eq(
                "active",
                true
            )
            .order(
                "created_at",
                {
                    ascending: true
                }
            );
    
    
    if (petsError) {
    
        console.error(
            "Pets error:",
            petsError
        );
    
    }
    
    
const clientPetsChanged =
        JSON.stringify(currentPets) !==
        JSON.stringify(pets || []);

    currentPets =
        pets || [];
    
    
    // UPCOMING VISITS

    const today =
        getLocalDateString();


    const {
        data: visits,
        error: visitsError
    } =
        await supabaseClient
            .from("visits")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .order(
                "visit_date",
                {
                    ascending: true
                }
            );


    if (visitsError) {

        console.error(
            "Visits error:",
            visitsError
        );

    }


    currentVisits =
        visits || [];


    // ========================================
    // VISIT PET RELATIONSHIPS
    // ========================================

    currentVisitPets =
        [];


    const visitIds =
        currentVisits.map(
            visit => visit.id
        );


    if (
        visitIds.length > 0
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


        if (visitPetsError) {

            console.error(
                "Visit pets error:",
                visitPetsError
            );

        } else {

            currentVisitPets =
                visitPets || [];

        }

    }

    await loadPetStats();

    const welcomeName =
        document.getElementById(
            "welcome-name"
        );


    if (welcomeName) {

        welcomeName.textContent =
            `Welcome, ${currentProfile.full_name || "Client"}`;

    }


    await renderHousehold();

    await renderPets();

if (
        !background ||
        clientPetsChanged
    ) {
        populateBookingPets();
        renderAdditionalPets();
    }


    if (
        !selectedUpcomingDate
    ) {

        const visitsToday =
            currentVisits.filter(
                visit =>
                    visit.visit_date ===
                    today
            );


        const firstFutureVisit =
            currentVisits.find(
                visit =>
                    visit.visit_date >
                    today
            );


        let startingDate =
            today;


        if (
            visitsToday.length > 0
        ) {

            startingDate =
                today;

        } else if (
            firstFutureVisit
        ) {

            startingDate =
                firstFutureVisit.visit_date;

        }


        const startDate =
            parseLocalDate(
                startingDate
            );


        upcomingCalendarYear =
            startDate.getFullYear();


        upcomingCalendarMonth =
            startDate.getMonth();


        selectedUpcomingDate =
            startingDate;

    }


renderUpcomingCalendar();

    // Don't wipe an open visit report during a background refresh.
    if (
        !background ||
        !activeClientVisitReportId
    ) {
        renderSelectedUpcomingServices();
    }

    renderBookingCalendar();


    loading.style.display =
        "none";


    dashboardContent.style.display =
        "block";


// ========================================
// INITIAL CLIENT NOTIFICATIONS
// ========================================

await loadClientNotifications();

subscribeToClientNotifications();

// ========================================
// INITIAL LATEST UPDATE / MOBILE APP HOME
// ========================================

// Instant start showed saved boarding info; get the latest now.
if (background) {
    clientBoardingData.loadedAt = 0;
}

renderMobileHomeDashboard();

// Only jump to Home on a fresh start, never during a background refresh.
if (
    !background &&
    window.matchMedia(
        "(max-width: 700px)"
    ).matches
) {
    setMobileAppScreen(
        "home"
    );
    setActiveMobileAppTab(
        "home"
    );
}

// Save a copy on this phone for the next instant start.
saveClientFastStart();
}

// ========================================
// HOUSEHOLD DISPLAY
// ========================================

async function renderHousehold() {

    if (!currentProfile) {
        return;
    }


    const name =
        currentProfile.full_name ||
        "Client";


    const email =
        currentProfile.email ||
        currentUser?.email ||
        "Email not available";


    const phone =
        currentProfile.phone ||
        "Phone not added";


    document.getElementById(
        "household-display-name"
    ).textContent =
        name;


    document.getElementById(
        "household-display-email"
    ).textContent =
        email;


    document.getElementById(
        "household-display-phone"
    ).textContent =
        phone;


    const initials =
        getInitials(
            name
        );


    const initialsElement =
        document.getElementById(
            "client-profile-initials"
        );


    const profileImage =
        document.getElementById(
            "client-profile-image"
        );


    initialsElement.textContent =
        initials;


    profileImage.style.display =
        "none";


    initialsElement.style.display =
        "flex";


    if (
        currentProfile.profile_photo_path
    ) {

        const photoUrl =
            await getProfilePhotoUrl(
                currentProfile.profile_photo_path
            );


        if (photoUrl) {

            profileImage.src =
                photoUrl;


            profileImage.style.display =
                "block";


            initialsElement.style.display =
                "none";

        }

    }


    renderHouseholdAddress();

    renderHouseholdContact();

    renderEmergencyContact();

    await renderAccountCredit();

    renderPropertyAccess();

    renderHomeNotes();

    updateDesktopSidebarClient();

}


// ========================================
// ACCOUNT CREDIT DISPLAY
// ========================================

async function renderAccountCredit() {

    const card =
        document.getElementById(
            "household-credit-card"
        );


    const container =
        document.getElementById(
            "household-display-credit"
        );


    if (
        !card ||
        !container
    ) {
        return;
    }


    // ========================================
    // HIDE UNTIL POSITIVE CREDIT IS CONFIRMED
    // ========================================

    // A credit that is already showing stays where it is while its balance is
    // checked again (it used to blink off and on at every refresh). It goes
    // away once the answer says there is none, or the check fails.
    const creditShowing =
        card.dataset.creditShown === "1" &&
        card.style.display !== "none";
    if (!creditShowing) {
        card.style.display =
            "none";
        container.textContent =
            "$0.00";
    }


    try {

        const {
            data,
            error
        } =
            await supabaseClient.rpc(
                "get_my_credit_balance"
            );


        if (error) {
            throw error;
        }


        const balance =
            Number(
                data || 0
            );


        // ========================================
        // SHOW ONLY POSITIVE CREDIT BALANCES
        // ========================================

        if (
            balance > 0
        ) {

            container.textContent =
                balance.toLocaleString(
                    "en-US",
                    {
                        style: "currency",
                        currency: "USD"
                    }
                );


            card.style.display =
                "";
            card.dataset.creditShown =
                "1";

        } else {
            card.style.display =
                "none";
            container.textContent =
                "$0.00";
            delete card.dataset.creditShown;
        }

    }
    catch (error) {

        console.error(
            "Credit balance error:",
            error
        );


        card.style.display =
            "none";
        delete card.dataset.creditShown;

    }

}

// ========================================
// HOUSEHOLD ADDRESS DISPLAY
// ========================================

function renderHouseholdAddress() {

    const container =
        document.getElementById(
            "household-display-address"
        );


    const household =
        currentHousehold || {};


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


    const cityStateZip =
        [
            household.city,
            household.state
        ]
            .filter(Boolean)
            .join(", ") +
        (
            household.zip_code
                ? ` ${household.zip_code}`
                : ""
        );


    if (
        cityStateZip.trim()
    ) {

        lines.push(
            cityStateZip.trim()
        );

    }


    if (
        lines.length === 0
    ) {

        container.textContent =
            "Not added";

        return;

    }


    container.innerHTML =
        lines
            .map(
                line =>
                    escapeHtml(line)
            )
            .join("<br>");

}


// ========================================
// CONTACT DISPLAY
// ========================================

function renderHouseholdContact() {

    document.getElementById(
        "household-display-contact-method"
    ).textContent =
        currentHousehold
            ?.preferred_contact_method ||
        "Not added";

}


// ========================================
// EMERGENCY DISPLAY
// ========================================

function renderEmergencyContact() {

    const container =
        document.getElementById(
            "household-display-emergency"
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


    const parts =
        [];


    if (name) {

        parts.push(
            `<strong>${escapeHtml(name)}</strong>`
        );

    }


    if (phone) {

        parts.push(
            escapeHtml(phone)
        );

    }


    container.innerHTML =
        parts.join("<br>");

}


// ========================================
// ACCESS DISPLAY
// ========================================

function renderPropertyAccess() {

    const access =
        currentPropertyAccess || {};


    setMultilineDisplay(
        "display-gate-code",
        access.gate_code,
        "Not added"
    );


    setMultilineDisplay(
        "display-door-code",
        access.door_code,
        "Not added"
    );


    setMultilineDisplay(
        "display-key-instructions",
        access.key_instructions,
        "Not added"
    );


    setMultilineDisplay(
        "display-alarm-instructions",
        access.alarm_instructions,
        "Not added"
    );


    setMultilineDisplay(
        "display-parking-instructions",
        access.parking_instructions,
        "Not added"
    );


    setMultilineDisplay(
        "display-other-access-notes",
        access.other_access_notes,
        "Not added"
    );

}


// ========================================
// HOME NOTES DISPLAY
// ========================================

function renderHomeNotes() {

    setMultilineDisplay(
        "household-display-home-notes",
        currentHousehold?.home_notes,
        "No home notes added."
    );

}


// ========================================
// PROFILE PHOTO URL
// ========================================

async function getProfilePhotoUrl(
    photoPath
) {

    if (!photoPath) {

        return null;

    }


    if (
        profilePhotoUrlCache.has(
            photoPath
        )
    ) {

        return profilePhotoUrlCache.get(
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
            "Profile photo signed URL error:",
            error
        );


        return null;

    }


    profilePhotoUrlCache.set(
        photoPath,
        data.signedUrl
    );


    return data.signedUrl;

}

// ========================================
// PROFILE DETAIL COLLAPSE TOGGLES
// ========================================

const propertyAccessToggle =
    document.getElementById(
        "property-access-toggle"
    );


const propertyAccessContent =
    document.getElementById(
        "property-access-content"
    );


const accountSecurityToggle =
    document.getElementById(
        "account-security-toggle"
    );


const accountSecurityContent =
    document.getElementById(
        "account-security-content"
    );


const clientNotificationsToggle =
    document.getElementById(
        "client-notifications-toggle"
    );


const clientNotificationsModal =
    document.getElementById(
        "client-notifications-modal"
    );


const clientNotificationsClose =
    document.getElementById(
        "client-notifications-close"
    );


// ========================================
// PROPERTY ACCESS TOGGLE
// ========================================

if (
    propertyAccessToggle &&
    propertyAccessContent
) {

    propertyAccessToggle.addEventListener(
        "click",
        () => {

            const isExpanded =
                propertyAccessToggle
                    .getAttribute(
                        "aria-expanded"
                    ) ===
                    "true";


            propertyAccessToggle.setAttribute(
                "aria-expanded",
                String(
                    !isExpanded
                )
            );


            propertyAccessContent.hidden =
                isExpanded;

        }
    );

}


// ========================================
// ACCOUNT SECURITY TOGGLE
// ========================================

if (
    accountSecurityToggle &&
    accountSecurityContent
) {

    accountSecurityToggle.addEventListener(
        "click",
        () => {

            const isExpanded =
                accountSecurityToggle
                    .getAttribute(
                        "aria-expanded"
                    ) ===
                    "true";


            accountSecurityToggle.setAttribute(
                "aria-expanded",
                String(
                    !isExpanded
                )
            );


            accountSecurityContent.hidden =
                isExpanded;

        }
    );

}


// ========================================
// OPEN CLIENT NOTIFICATION SETTINGS
// ========================================

function openClientNotificationSettings() {

    if (
        !clientNotificationsModal
    ) {

        return;

    }


    clientNotificationsModal.hidden =
        false;


    document.body.classList.add(
        "client-notifications-modal-open"
    );


    window.requestAnimationFrame(
        () => {

            clientNotificationsClose
                ?.focus({
                    preventScroll:
                        true
                });

        }
    );

}


// ========================================
// CLOSE CLIENT NOTIFICATION SETTINGS
// ========================================

function closeClientNotificationSettings() {

    if (
        !clientNotificationsModal
    ) {

        return;

    }


    clientNotificationsModal.hidden =
        true;


    document.body.classList.remove(
        "client-notifications-modal-open"
    );

}


// ========================================
// NOTIFICATION SETTINGS LAUNCHER
// ========================================

clientNotificationsToggle
    ?.addEventListener(
        "click",
        openClientNotificationSettings
    );


// ========================================
// NOTIFICATION SETTINGS CLOSE BUTTON
// ========================================

clientNotificationsClose
    ?.addEventListener(
        "click",
        closeClientNotificationSettings
    );


// ========================================
// NOTIFICATION SETTINGS BACKDROP
// ========================================

clientNotificationsModal
    ?.addEventListener(
        "click",
        event => {

            if (
                event.target.closest(
                    "[data-client-notifications-close]"
                )
            ) {

                closeClientNotificationSettings();

            }

        }
    );


// ========================================
// NOTIFICATION SETTINGS ESCAPE KEY
// ========================================

document.addEventListener(
    "keydown",
    event => {

        if (
            event.key !==
                "Escape" ||
            !clientNotificationsModal ||
            clientNotificationsModal.hidden
        ) {

            return;

        }


        closeClientNotificationSettings();

    }
);

// ========================================
// HOUSEHOLD EDIT FORM
// ========================================

const editHouseholdButton =
    document.getElementById(
        "edit-household-button"
    );


const householdFormPanel =
    document.getElementById(
        "household-form-panel"
    );


const householdForm =
    document.getElementById(
        "household-form"
    );


if (editHouseholdButton) {

    editHouseholdButton.addEventListener(
        "click",
        openHouseholdForm
    );

}


const closeHouseholdFormButton =
    document.getElementById(
        "close-household-form-button"
    );


if (closeHouseholdFormButton) {

    closeHouseholdFormButton.addEventListener(
        "click",
        closeHouseholdForm
    );

}


const cancelHouseholdButton =
    document.getElementById(
        "cancel-household-button"
    );


if (cancelHouseholdButton) {

    cancelHouseholdButton.addEventListener(
        "click",
        closeHouseholdForm
    );

}


// ========================================
// OPEN HOUSEHOLD FORM
// ========================================

async function openHouseholdForm() {

    pendingClientPhotoFile =
        null;


    clearClientPhotoPreviewUrl();


    const profile =
        currentProfile || {};


    const household =
        currentHousehold || {};


    const access =
        currentPropertyAccess || {};


    document.getElementById(
        "household-full-name"
    ).value =
        profile.full_name || "";


    document.getElementById(
        "household-phone"
    ).value =
        profile.phone || "";


    document.getElementById(
        "household-email"
    ).value =
        profile.email ||
        currentUser?.email ||
        "";


    document.getElementById(
        "household-street-address"
    ).value =
        household.street_address || "";


    document.getElementById(
        "household-address-line-2"
    ).value =
        household.address_line_2 || "";


    document.getElementById(
        "household-city"
    ).value =
        household.city || "";


    document.getElementById(
        "household-state"
    ).value =
        household.state || "";


    document.getElementById(
        "household-zip"
    ).value =
        household.zip_code || "";


    document.getElementById(
        "household-preferred-contact"
    ).value =
        household.preferred_contact_method || "";


    document.getElementById(
        "emergency-contact-name"
    ).value =
        household.emergency_contact_name || "";


    document.getElementById(
        "emergency-contact-phone"
    ).value =
        household.emergency_contact_phone || "";


    document.getElementById(
        "household-home-notes"
    ).value =
        household.home_notes || "";


    document.getElementById(
        "access-gate-code"
    ).value =
        access.gate_code || "";


    document.getElementById(
        "access-door-code"
    ).value =
        access.door_code || "";


    document.getElementById(
        "access-key-instructions"
    ).value =
        access.key_instructions || "";


    document.getElementById(
        "access-alarm-instructions"
    ).value =
        access.alarm_instructions || "";


    document.getElementById(
        "access-parking-instructions"
    ).value =
        access.parking_instructions || "";


    document.getElementById(
        "access-other-notes"
    ).value =
        access.other_access_notes || "";


    document.getElementById(
        "household-form-message"
    ).textContent =
        "";


    await setClientFormPhotoPreview();


    householdFormPanel.style.display =
        "block";


    householdFormPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}


// ========================================
// CLOSE HOUSEHOLD FORM
// ========================================

function closeHouseholdForm() {

    pendingClientPhotoFile =
        null;


    clearClientPhotoPreviewUrl();


    document.getElementById(
        "client-photo-input"
    ).value =
        "";


    householdFormPanel.style.display =
        "none";

}


// ========================================
// CLIENT FORM PHOTO PREVIEW
// ========================================

async function setClientFormPhotoPreview() {

    const preview =
        document.getElementById(
            "client-photo-preview"
        );


    const initials =
        document.getElementById(
            "client-photo-preview-initials"
        );


    initials.textContent =
        getInitials(
            currentProfile?.full_name ||
            "Client"
        );


    preview.style.display =
        "none";


    initials.style.display =
        "flex";


    if (
        currentProfile
            ?.profile_photo_path
    ) {

        const url =
            await getProfilePhotoUrl(
                currentProfile.profile_photo_path
            );


        if (url) {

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
// CLIENT PHOTO INPUT
// ========================================

const clientPhotoInput =
    document.getElementById(
        "client-photo-input"
    );


if (clientPhotoInput) {

        clientPhotoInput.addEventListener(
        "change",
        async event => {

            const file =
                event.target.files[0];


            const message =
                document.getElementById(
                    "household-form-message"
                );


            message.textContent =
                "";


            if (!file) {

                pendingClientPhotoFile =
                    null;

                return;

            }


            if (
                !ALLOWED_PHOTO_TYPES.includes(
                    file.type
                )
            ) {

                clientPhotoInput.value = "";
            pendingClientPhotoFile = null;
            message.textContent = "Please choose a JPG, PNG, or WebP image.";
            window.PisFormErrors?.fromPageMessage(clientPhotoInput);
            return;

            }


            if (
                file.size >
                MAX_PHOTO_ORIGINAL_SIZE
            ) {

                clientPhotoInput.value = "";
            pendingClientPhotoFile = null;
            message.textContent = "That photo is too large to open here. Choose a different one.";
            window.PisFormErrors?.fromPageMessage(clientPhotoInput);
            return;

            }


                        // Drag and zoom inside a circle first (photo-cover.js); Cancel keeps the old photo.
            let cropped = file;
            try {
                cropped = window.PisCover?.cropFile ? await window.PisCover.cropFile(file, { title: 'Adjust Your Photo' }) : file;
            } catch (error) {
                cropped = file;
                console.warn("Photo crop:", error?.message || error);
            }
            if (!cropped) {
                clientPhotoInput.value = "";
                return;
            }
            // Normally this is a small square by now. If the photo could not be shrunk at all, a big one stops here.
            if (cropped.size > MAX_PHOTO_SIZE) {
                clientPhotoInput.value = "";
                message.textContent = "We couldn't shrink that photo. Choose a different one.";
                window.PisFormErrors?.fromPageMessage(clientPhotoInput);
                return;
            }

            pendingClientPhotoFile =
                cropped;

            clearClientPhotoPreviewUrl();

            clientPhotoPreviewObjectUrl =
                URL.createObjectURL(
                    cropped
                );


            const preview =
                document.getElementById(
                    "client-photo-preview"
                );


            preview.src =
                clientPhotoPreviewObjectUrl;


            preview.style.display =
                "block";


            document.getElementById(
                "client-photo-preview-initials"
            ).style.display =
                "none";

        }
    );

}

// ========================================
// CLIENT PROFILE INPUT HELPERS
// ========================================

function formatClientPhoneNumber(
    value
) {

    const digits =
        String(
            value || ""
        )
            .replace(
                /\D/g,
                ""
            )
            .slice(
                0,
                10
            );


    if (
        digits.length <=
        3
    ) {

        return digits;

    }


    if (
        digits.length <=
        6
    ) {

        return (
            `${digits.slice(0, 3)}-` +
            `${digits.slice(3)}`
        );

    }


    return (
        `${digits.slice(0, 3)}-` +
        `${digits.slice(3, 6)}-` +
        `${digits.slice(6, 10)}`
    );

}


function isValidClientFullName(
    value
) {

    const parts =
        String(
            value || ""
        )
            .trim()
            .split(
                /\s+/
            )
            .filter(Boolean);


    return (
        parts.length >= 2 &&
        parts.every(
            part =>
                part.length >= 2
        )
    );

}


// ========================================
// CLIENT PROFILE LIVE FORMATTING
// ========================================

const householdPhoneInput =
    document.getElementById(
        "household-phone"
    );


const emergencyPhoneInput =
    document.getElementById(
        "emergency-contact-phone"
    );


const householdZipInput =
    document.getElementById(
        "household-zip"
    );


householdPhoneInput
    ?.addEventListener(
        "input",
        () => {

            householdPhoneInput.value =
                formatClientPhoneNumber(
                    householdPhoneInput.value
                );

        }
    );


emergencyPhoneInput
    ?.addEventListener(
        "input",
        () => {

            emergencyPhoneInput.value =
                formatClientPhoneNumber(
                    emergencyPhoneInput.value
                );

        }
    );


householdZipInput
    ?.addEventListener(
        "input",
        () => {

            householdZipInput.value =
                householdZipInput.value
                    .replace(
                        /\D/g,
                        ""
                    )
                    .slice(
                        0,
                        5
                    );

        }
    );

// ========================================
// HOUSEHOLD FIELD VALIDATION
// ========================================

function formatHouseholdPhoneNumber(
    value
) {

    const digits =
        String(
            value || ""
        )
            .replace(
                /\D/g,
                ""
            )
            .slice(
                0,
                10
            );


    if (
        digits.length <=
        3
    ) {

        return digits;

    }


    if (
        digits.length <=
        6
    ) {

        return (
            `${digits.slice(0, 3)}-` +
            `${digits.slice(3)}`
        );

    }


    return (
        `${digits.slice(0, 3)}-` +
        `${digits.slice(3, 6)}-` +
        `${digits.slice(6, 10)}`
    );

}


function isValidHouseholdFullName(
    value
) {

    const parts =
        String(
            value || ""
        )
            .trim()
            .split(
                /\s+/
            )
            .filter(Boolean);


    return (
        parts.length >=
        2
    );

}


function clearHouseholdFieldErrors() {

    document
        .querySelectorAll(
            ".household-field-error"
        )
        .forEach(
            field => {

                field.classList.remove(
                    "household-field-error"
                );

                field.removeAttribute(
                    "aria-invalid"
                );

            }
        );

}


function clearHouseholdFieldError(
    event
) {

    const field =
        event?.target;


    if (!field) {
        return;
    }


    field.classList.remove(
        "household-field-error"
    );


    field.removeAttribute(
        "aria-invalid"
    );

}


function focusHouseholdFieldError(
    field,
    message = ""
) {
    if (!field) {
        return false;
    }
    if (window.PisFormErrors && message) {
        field.classList.add("household-field-error");
        window.PisFormErrors.show(field, message);
        return true;
    }


    field.classList.add(
        "household-field-error"
    );


    field.setAttribute(
        "aria-invalid",
        "true"
    );


    field.focus({
        preventScroll: true
    });


    field.scrollIntoView({
        behavior:
            window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches
                ? "auto"
                : "smooth",

        block:
            "center"
    });


    return false;

}


// ========================================
// HOUSEHOLD PHONE LIVE FORMATTING
// ========================================

const validationHouseholdPhoneInput =
    document.getElementById(
        "household-phone"
    );


if (
    validationHouseholdPhoneInput
) {

    validationHouseholdPhoneInput.addEventListener(
        "input",
        event => {

            event.target.value =
                formatHouseholdPhoneNumber(
                    event.target.value
                );


            clearHouseholdFieldError(
                event
            );

        }
    );

}


// ========================================
// EMERGENCY PHONE LIVE FORMATTING
// ========================================

const validationEmergencyContactPhoneInput =
    document.getElementById(
        "emergency-contact-phone"
    );


if (
    validationEmergencyContactPhoneInput
) {

    validationEmergencyContactPhoneInput.addEventListener(
        "input",
        event => {

            event.target.value =
                formatHouseholdPhoneNumber(
                    event.target.value
                );


            clearHouseholdFieldError(
                event
            );

        }
    );

}


// ========================================
// HOUSEHOLD ZIP LIVE FORMATTING
// ========================================

const validationHouseholdZipInput =
    document.getElementById(
        "household-zip"
    );


if (
    validationHouseholdZipInput
) {

    validationHouseholdZipInput.addEventListener(
        "input",
        event => {

            event.target.value =
                String(
                    event.target.value ||
                    ""
                )
                    .replace(
                        /\D/g,
                        ""
                    )
                    .slice(
                        0,
                        5
                    );


            clearHouseholdFieldError(
                event
            );

        }
    );

}


// ========================================
// CLEAR REQUIRED FIELD ERROR STATES
// ========================================

[
    "household-full-name",
    "household-street-address",
    "household-city",
    "household-state"
]
    .forEach(
        id => {

            const field =
                document.getElementById(
                    id
                );


            field?.addEventListener(
                "input",
                clearHouseholdFieldError
            );


            field?.addEventListener(
                "change",
                clearHouseholdFieldError
            );

        }
    );


// ========================================
// SAVE HOUSEHOLD
// ========================================

if (householdForm) {

    householdForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            const message =
                document.getElementById(
                    "household-form-message"
                );


            const saveButton =
                document.getElementById(
                    "save-household-button"
                );


            clearHouseholdFieldErrors();


            // ========================================
            // GET FORM FIELDS
            // ========================================

            const fullNameField =
                document.getElementById(
                    "household-full-name"
                );


            const phoneField =
                document.getElementById(
                    "household-phone"
                );


            const streetAddressField =
                document.getElementById(
                    "household-street-address"
                );


            const addressLine2Field =
                document.getElementById(
                    "household-address-line-2"
                );


            const cityField =
                document.getElementById(
                    "household-city"
                );


            const stateField =
                document.getElementById(
                    "household-state"
                );


            const zipField =
                document.getElementById(
                    "household-zip"
                );


            const emergencyContactNameField =
                document.getElementById(
                    "emergency-contact-name"
                );


            const emergencyPhoneField =
                document.getElementById(
                    "emergency-contact-phone"
                );


            // ========================================
            // NORMALIZE FORM VALUES
            // ========================================

            const fullName =
                formatProperName(
                    fullNameField?.value
                );


            const phone =
                String(
                    phoneField?.value ||
                    ""
                )
                    .trim();


            const streetAddress =
                formatStreetAddress(
                    streetAddressField?.value
                );


            const addressLine2 =
                formatAddressLine2(
                    addressLine2Field?.value
                );


            const city =
                formatCityName(
                    cityField?.value
                );


            const state =
                formatStateAbbreviation(
                    stateField?.value
                );


            const zip =
                String(
                    zipField?.value ||
                    ""
                )
                    .trim();


            const emergencyContactName =
                formatProperName(
                    emergencyContactNameField
                        ?.value
                );


            const emergencyPhone =
                String(
                    emergencyPhoneField?.value ||
                    ""
                )
                    .trim();


            // ========================================
            // PUT NORMALIZED VALUES BACK IN FORM
            // ========================================

            if (fullNameField) {

                fullNameField.value =
                    fullName;

            }


            if (streetAddressField) {

                streetAddressField.value =
                    streetAddress;

            }


            if (addressLine2Field) {

                addressLine2Field.value =
                    addressLine2;

            }


            if (cityField) {

                cityField.value =
                    city;

            }


            if (stateField) {

                stateField.value =
                    state;

            }


            if (
                emergencyContactNameField
            ) {

                emergencyContactNameField
                    .value =
                    emergencyContactName;

            }


            // ========================================
            // FULL NAME VALIDATION
            // ========================================

            if (
                !isValidHouseholdFullName(
                    fullName
                )
            ) {

                focusHouseholdFieldError(
            fullNameField,
            "Enter your first and last name."
        );

                return;

            }


            // ========================================
            // PHONE VALIDATION
            // ========================================

            const phoneDigits =
                phone.replace(
                    /\D/g,
                    ""
                );


            if (
                phoneDigits.length !==
                10
            ) {

                focusHouseholdFieldError(
            phoneField,
            "Enter a 10-digit phone number."
        );

                return;

            }


            // ========================================
            // STREET ADDRESS VALIDATION
            // ========================================

            if (
                !streetAddress
            ) {

                focusHouseholdFieldError(
            streetAddressField,
            "Enter your street address."
        );

                return;

            }


            // ========================================
            // CITY VALIDATION
            // ========================================

            if (
                !city
            ) {

                focusHouseholdFieldError(
            cityField,
            "Enter your city."
        );

                return;

            }


            // ========================================
            // STATE VALIDATION
            // ========================================

            if (
                !state
            ) {

                focusHouseholdFieldError(
            stateField,
            "Choose your state."
        );

                return;

            }


            // ========================================
            // ZIP VALIDATION
            // ========================================

            if (
                !/^\d{5}$/.test(
                    zip
                )
            ) {

                focusHouseholdFieldError(
            zipField,
            "Enter a 5-digit ZIP code."
        );

                return;

            }


            // ========================================
            // EMERGENCY PHONE VALIDATION
            // ========================================

            if (
                emergencyPhone &&
                emergencyPhone.replace(
                    /\D/g,
                    ""
                ).length !==
                10
            ) {

                focusHouseholdFieldError(
            emergencyPhoneField,
            "Enter a 10-digit phone number for your emergency contact, or leave it blank."
        );

                return;

            }


            saveButton.disabled =
                true;


            saveButton.textContent =
                "Saving...";


            try {

                // ========================================
                // UPDATE CLIENT PROFILE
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
                                    "household-phone"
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
                // SAVE HOUSEHOLD
                // ========================================

                const householdPayload = {

                    client_id:
                        currentUser.id,

                    street_address:
                        streetAddress ||
                        null,

                    address_line_2:
                        addressLine2 ||
                        null,

                    city:
                        city ||
                        null,

                    state:
                        state ||
                        null,

                    zip_code:
                        valueOrNull(
                            "household-zip"
                        ),

                    preferred_contact_method:
                        valueOrNull(
                            "household-preferred-contact"
                        ),

                    emergency_contact_name:
                        emergencyContactName ||
                        null,

                    emergency_contact_phone:
                        valueOrNull(
                            "emergency-contact-phone"
                        ),

                    home_notes:
                        valueOrNull(
                            "household-home-notes"
                        )

                };


                const {
                    error: householdError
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
                    householdError
                ) {

                    throw householdError;

                }


                // ========================================
                // SAVE PROPERTY ACCESS
                // ========================================

                const propertyAccessPayload = {

                    client_id:
                        currentUser.id,

                    gate_code:
                        valueOrNull(
                            "access-gate-code"
                        ),

                    door_code:
                        valueOrNull(
                            "access-door-code"
                        ),

                    key_instructions:
                        valueOrNull(
                            "access-key-instructions"
                        ),

                    alarm_instructions:
                        valueOrNull(
                            "access-alarm-instructions"
                        ),

                    parking_instructions:
                        valueOrNull(
                            "access-parking-instructions"
                        ),

                    other_access_notes:
                        valueOrNull(
                            "access-other-notes"
                        )

                };


                const {
                    error: propertyAccessError
                } =
                    await supabaseClient
                        .from("property_access")
                        .upsert(
                            propertyAccessPayload,
                            {
                                onConflict:
                                    "client_id"
                            }
                        );


                if (
                    propertyAccessError
                ) {

                    throw propertyAccessError;

                }


                // ========================================
                // SAVE PROFILE PHOTO
                // ========================================

                if (
                    pendingClientPhotoFile
                ) {

                    const oldPhotoPath =
                        currentProfile
                            ?.profile_photo_path ||
                        null;


                    const newPhotoPath =
                        await uploadClientPhoto(
                            pendingClientPhotoFile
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
                            error:
                                oldDeleteError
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
                            oldDeleteError
                        ) {

                            console.warn(
                                "Old profile photo cleanup failed:",
                                oldDeleteError
                            );

                        }

                    }

                }


                // ========================================
                // REFRESH + CLOSE
                // ========================================

                await refreshHousehold();


                closeHouseholdForm();


                saveButton.disabled =
                    false;


                saveButton.textContent =
                    "Save Profile";

            }
            catch (error) {

                console.error(
                    "Household save error:",
                    error
                );


                if (message) {

                    message.textContent =
                        "We couldn't save your household information.";

                }


                saveButton.disabled =
                    false;


                saveButton.textContent =
                    "Save Profile";

            }

        }
    );

}


// ========================================
// CHANGE ACCOUNT PASSWORD
// ========================================

const changePasswordForm =
    document.getElementById(
        "change-password-form"
    );


if (
    changePasswordForm
) {

    changePasswordForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            const newPasswordField =
                document.getElementById(
                    "new-password"
                );


            const confirmPasswordField =
                document.getElementById(
                    "confirm-new-password"
                );


            const changePasswordButton =
                document.getElementById(
                    "change-password-button"
                );


            const message =
                document.getElementById(
                    "change-password-message"
                );


            if (
                !newPasswordField ||
                !confirmPasswordField ||
                !changePasswordButton
            ) {

                return;

            }


            const newPassword =
                String(
                    newPasswordField.value ||
                    ""
                );


            const confirmPassword =
                String(
                    confirmPasswordField.value ||
                    ""
                );


            // ========================================
            // RESET VALIDATION STATE
            // ========================================

            newPasswordField.classList.remove(
                "change-password-field-error"
            );


            confirmPasswordField.classList.remove(
                "change-password-field-error"
            );


            if (
                message
            ) {

                message.textContent =
                    "";

                message.classList.remove(
                    "is-success",
                    "is-error"
                );

            }


            // ========================================
            // PASSWORD LENGTH VALIDATION
            // ========================================

            if (
                newPassword.length <
                8
            ) {

                newPasswordField.classList.add(
                    "change-password-field-error"
                );


                if (
                    message
                ) {

                    message.textContent = newPassword ? "Your new password must be at least 8 characters." : "Enter a new password.";
                message.classList.add("is-error");
                window.PisFormErrors?.fromPageMessage(newPasswordField);
            }


                newPasswordField.focus();


                return;

            }


            // ========================================
            // CONFIRM PASSWORD VALIDATION
            // ========================================

            if (
                newPassword !==
                confirmPassword
            ) {

                confirmPasswordField.classList.add(
                    "change-password-field-error"
                );


                if (
                    message
                ) {

                    message.textContent = "Your passwords do not match.";
                message.classList.add("is-error");
                window.PisFormErrors?.fromPageMessage(confirmPasswordField);
            }


                confirmPasswordField.focus();


                return;

            }


            // ========================================
            // UPDATE BUTTON STATE
            // ========================================

            changePasswordButton.disabled =
                true;


            changePasswordButton.textContent =
                "Updating...";


            try {


                // ========================================
                // UPDATE SUPABASE AUTH PASSWORD
                // ========================================

                const {
                    error
                } =
                    await supabaseClient
                        .auth
                        .updateUser({

                            password:
                                newPassword

                        });


                if (
                    error
                ) {

                    throw error;

                }

                // keep a saved Face ID sign-in working with the new password (native-faceid.js)
                void window.PisFaceId?.passwordChanged?.(
                    currentUser?.email || currentProfile?.email,
                    newPassword
                );


                // ========================================
                // CLEAR PASSWORD FIELDS
                // ========================================

                newPasswordField.value =
                    "";


                confirmPasswordField.value =
                    "";


                newPasswordField.classList.remove(
                    "change-password-field-error"
                );


                confirmPasswordField.classList.remove(
                    "change-password-field-error"
                );


                // ========================================
                // SUCCESS MESSAGE
                // ========================================

                if (
                    message
                ) {

                    message.textContent =
                        "Password updated successfully.";

                    message.classList.remove(
                        "is-error"
                    );


                    message.classList.add(
                        "is-success"
                    );

                }

            }
            catch (
                error
            ) {

                console.error(
                    "Password update error:",
                    error
                );


                if (
                    message
                ) {

                    let errorMessage =
                        "We couldn't update your password. Please try again.";


                    const errorText =
                        String(
                            error?.message ||
                            ""
                        )
                            .toLowerCase();


                    if (
                        errorText.includes(
                            "same password"
                        ) ||
                        errorText.includes(
                            "different from the old password"
                        )
                    ) {

                        errorMessage =
                            "Your new password must be different from your current password.";

                    }


                    if (
                        errorText.includes(
                            "password should be at least"
                        ) ||
                        errorText.includes(
                            "password must be at least"
                        )
                    ) {

                        errorMessage =
                            "Your new password does not meet the password requirements.";

                    }


                    message.textContent =
                        errorMessage;


                    message.classList.remove(
                        "is-success"
                    );


                    message.classList.add(
                        "is-error"
                    );

                }

            }
            finally {

                changePasswordButton.disabled =
                    false;


                changePasswordButton.textContent =
                    "Update Password";

            }

        }
    );


    // ========================================
    // CLEAR PASSWORD ERRORS WHILE TYPING
    // ========================================

    [
        "new-password",
        "confirm-new-password"
    ]
        .forEach(
            id => {

                const field =
                    document.getElementById(
                        id
                    );


                field?.addEventListener(
                    "input",
                    () => {

                        field.classList.remove(
                            "change-password-field-error"
                        );


                        const message =
                            document.getElementById(
                                "change-password-message"
                            );


                        if (
                            message
                        ) {

                            message.textContent =
                                "";


                            message.classList.remove(
                                "is-success",
                                "is-error"
                            );

                        }

                    }
                );

            }
        );

}


// ========================================
// UPLOAD CLIENT PHOTO
// ========================================

async function uploadClientPhoto(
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
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                }
            );


    if (error) {

        throw error;

    }


    return filePath;

}


// ========================================
// REFRESH HOUSEHOLD
// ========================================

async function refreshHousehold() {

    const [
        profileResult,
        householdResult,
        accessResult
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
                .maybeSingle(),

            supabaseClient
                .from("property_access")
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


    if (
        accessResult.error
    ) {

        throw accessResult.error;

    }


    currentProfile =
        profileResult.data;


    currentHousehold =
        householdResult.data || null;


    currentPropertyAccess =
        accessResult.data || null;


    profilePhotoUrlCache.clear();


    const welcomeName =
        document.getElementById(
            "welcome-name"
        );


    if (welcomeName) {

        welcomeName.textContent =
            `Welcome, ${currentProfile.full_name || "Client"}`;

    }


    await renderHousehold();

}


// ========================================
// PET DISPLAY
// ========================================

async function renderPets() {

    const container =
        document.getElementById(
            "pet-info"
        );


    if (!container) {
        return;
    }


    if (
        currentPets.length === 0
    ) {

        container.innerHTML =
            `
                <div class="no-pets-state">

                    <img
                        src="${DEFAULT_PET_AVATAR}"
                        alt=""
                        class="no-pets-avatar"
                    >

                    <strong>
                        No pets added yet
                    </strong>

                    <p>
                        Add your first pet to start building their care profile.
                    </p>

                </div>
            `;

        return;

    }


    const renderedPets =
        await Promise.all(

            currentPets.map(
                async pet => {

                    const photoUrl =
                        await getPetDisplayUrl(
                            pet
                        );


                    const breed =
                        pet.breed ||
                        "Breed not added";


                    const gender =
                        pet.gender ||
                        "Gender not added";


                    const birthday =
                        pet.birthday
                            ? formatPetBirthday(
                                pet.birthday
                            )
                            : "Not added";


                    const feedingNotes =
                        pet.feeding_notes ||
                        "No feeding notes added.";


                    const careNotes =
                        pet.care_notes ||
                        "No care notes added.";


                    return `
                        <article class="pet-profile-card">

                            <div class="pet-profile-top">

                                <img
                                    src="${escapeHtml(photoUrl)}"
                                    alt="${escapeHtml(pet.name)}"
                                    class="pet-profile-photo"
                                    data-pet-image
                                >


                                <div class="pet-profile-summary">

                                    <h4>
                                        ${escapeHtml(pet.name)}
                                    </h4>

                                    <p class="pet-profile-subtitle">
                                        ${escapeHtml(breed)}
                                        <span>•</span>
                                        ${escapeHtml(gender)}
                                    </p>

                                    <p class="pet-profile-birthday">
                                        <strong>Birthday:</strong>
                                        ${escapeHtml(birthday)}
                                    </p>

                                </div>


                                <button
                                    type="button"
                                    class="edit-pet-button"
                                    data-pet-id="${pet.id}"
                                >
                                    Edit Pet
                                </button>

                            </div>

                            ${buildPetStatsHtml(pet)}

                            ${buildPetPhotoStripHtml(pet)}

                            <div class="pet-profile-details">

                                <div class="pet-detail-block">

                                    <span class="pet-detail-label">
                                        Feeding Notes
                                    </span>

                                    <p>
                                        ${formatMultilineText(feedingNotes)}
                                    </p>

                                </div>


                                <div class="pet-detail-block">

                                    <span class="pet-detail-label">
                                        Care Notes
                                    </span>

                                    <p>
                                        ${formatMultilineText(careNotes)}
                                    </p>

                                </div>

                            </div>

                        </article>
                    `;

                }
            )

        );


    const petsHtml =
        renderedPets.join("");

    // Nothing changed: leave the cards (and their photos) as they are, so nothing blinks.
    if (
        container.__pisPetsHtml === petsHtml &&
        container.querySelector(".pet-profile-card")
    ) {
        return;
    }

    container.__pisPetsHtml =
        petsHtml;

    container.innerHTML =
        petsHtml;


    container
        .querySelectorAll(
            "[data-pet-image]"
        )
        .forEach(
            image => {

                image.addEventListener(
                    "error",
                    () => {

                        image.src =
                            DEFAULT_PET_AVATAR;

                    },
                    {
                        once: true
                    }
                );

            }
        );


    container
        .querySelectorAll(
            ".edit-pet-button"
        )
        .forEach(
            button => {

                button.addEventListener(
                    "click",
                    () => {

                        openEditPetForm(
                            Number(
                                button.dataset.petId
                            )
                        );

                    }
                );

            }
        );

}


// ========================================
// PRIVATE PET PHOTO URL
// ========================================

// Pet photo links last an hour. One is reused for 50 minutes, across app opens too (kept on
// this phone), so a photo comes from the phone's copy instead of downloading again, and
// never blinks blank when the pets reload.
const PET_PHOTO_LINKS_KEY = "pis-pet-urls";
const PET_PHOTO_LINK_REUSE_MS = 50 * 60 * 1000;
const petPhotoUrlAt = new Map();
let petPhotoLinksRead = "";

function keptPetPhotoLink(path) {
    const uid = currentUser?.id || "";
    if (uid && petPhotoLinksRead !== uid) {
        petPhotoLinksRead = uid;
        try {
            const kept = JSON.parse(localStorage.getItem(PET_PHOTO_LINKS_KEY) || "null");
            if (kept?.uid === uid && Array.isArray(kept.list)) {
                for (const [keptPath, url, at] of kept.list) {
                    if (keptPath && url && !petPhotoUrlCache.has(keptPath) && Date.now() - Number(at) < PET_PHOTO_LINK_REUSE_MS) {
                        petPhotoUrlCache.set(keptPath, url);
                        petPhotoUrlAt.set(keptPath, Number(at));
                    }
                }
            }
        } catch (error) { /* nothing kept */ }
    }
    if (!petPhotoUrlCache.has(path)) return "";
    if (Date.now() - (petPhotoUrlAt.get(path) || 0) >= PET_PHOTO_LINK_REUSE_MS) {
        petPhotoUrlCache.delete(path);
        petPhotoUrlAt.delete(path);
        return "";
    }
    return petPhotoUrlCache.get(path);
}

function keepPetPhotoLinks() {
    try {
        const list = [...petPhotoUrlCache.entries()]
            .map(([path, url]) => [path, url, petPhotoUrlAt.get(path) || 0])
            .filter(([, , at]) => Date.now() - at < PET_PHOTO_LINK_REUSE_MS);
        localStorage.setItem(PET_PHOTO_LINKS_KEY, JSON.stringify({ uid: currentUser?.id || "", list }));
    } catch (error) { /* storage full: links are made again next time */ }
}

async function getPetDisplayUrl(
    pet
) {

    if (!pet.photo_path) {

        return DEFAULT_PET_AVATAR;

    }


    const keptLink =
        keptPetPhotoLink(
            pet.photo_path
        );

    if (keptLink) {

        return keptLink;

    }


    const {
        data,
        error
    } =
        await supabaseClient
            .storage
            .from(
                PET_PHOTO_BUCKET
            )
            .createSignedUrl(
                pet.photo_path,
                3600
            );


    if (
        error ||
        !data?.signedUrl
    ) {

        return DEFAULT_PET_AVATAR;

    }


    petPhotoUrlCache.set(
        pet.photo_path,
        data.signedUrl
    );

    petPhotoUrlAt.set(
        pet.photo_path,
        Date.now()
    );

    keepPetPhotoLinks();


    return data.signedUrl;

}

// ========================================
// ADD / EDIT PET FORM
// ========================================

const addPetButton =
    document.getElementById(
        "add-pet-button"
    );


const petFormPanel =
    document.getElementById(
        "pet-form-panel"
    );


const petForm =
    document.getElementById(
        "pet-form"
    );


const removePetButton =
    document.getElementById(
        "remove-pet-button"
    );


if (addPetButton) {

    addPetButton.addEventListener(
        "click",
        openAddPetForm
    );

}


document
    .getElementById(
        "close-pet-form-button"
    )
    ?.addEventListener(
        "click",
        closePetForm
    );


document
    .getElementById(
        "cancel-pet-button"
    )
    ?.addEventListener(
        "click",
        closePetForm
    );


function openAddPetForm() {

    editingPet =
        null;


    pendingPetPhotoFile =
        null;


    clearPetPhotoPreviewUrl();


    petForm.reset();


    document.getElementById(
        "pet-form-title"
    ).textContent =
        "Add Pet";


    document.getElementById(
        "save-pet-button"
    ).textContent =
        "Add Pet";


    if (
        removePetButton
    ) {

        removePetButton.style.display =
            "none";

    }


    document.getElementById(
        "pet-photo-preview"
    ).src =
        DEFAULT_PET_AVATAR;


    document.getElementById(
        "pet-form-message"
    ).textContent =
        "";


    petFormPanel.style.display =
        "block";


    petFormPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}


// ========================================
// EDIT PET
// ========================================

async function openEditPetForm(
    petId
) {

    const pet =
        currentPets.find(
            item =>
                Number(item.id) ===
                Number(petId)
        );


    if (!pet) {
        return;
    }


    editingPet =
        pet;


    pendingPetPhotoFile =
        null;


    clearPetPhotoPreviewUrl();


    document.getElementById(
        "pet-form-title"
    ).textContent =
        `Edit ${pet.name}`;


    document.getElementById(
        "save-pet-button"
    ).textContent =
        "Save Changes";


    if (
        removePetButton
    ) {

        removePetButton.style.display =
            "";

    }


    document.getElementById(
        "pet-id"
    ).value =
        pet.id;


    document.getElementById(
        "pet-name"
    ).value =
        pet.name || "";


    document.getElementById(
        "pet-breed"
    ).value =
        pet.breed || "";


    document.getElementById(
        "pet-gender"
    ).value =
        pet.gender || "";


    document.getElementById(
        "pet-birthday"
    ).value =
        pet.birthday || "";


    document.getElementById(
        "pet-feeding-notes"
    ).value =
        pet.feeding_notes || "";


    document.getElementById(
        "pet-care-notes"
    ).value =
        pet.care_notes || "";


    document.getElementById(
        "pet-photo-input"
    ).value =
        "";


    document.getElementById(
        "pet-form-message"
    ).textContent =
        "";


    document.getElementById(
        "pet-photo-preview"
    ).src =
        await getPetDisplayUrl(
            pet
        );


    petFormPanel.style.display =
        "block";


    petFormPanel.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}

// ========================================
// CLOSE PET
// ========================================

function closePetForm() {

    editingPet =
        null;


    pendingPetPhotoFile =
        null;


    clearPetPhotoPreviewUrl();


    petForm?.reset();


    if (
        removePetButton
    ) {

        removePetButton.style.display =
            "none";

        removePetButton.disabled =
            false;

        removePetButton.textContent =
            "Remove Pet";

    }


    if (
        petFormPanel
    ) {

        petFormPanel.style.display =
            "none";

    }

}


// ========================================
// REMOVE PET
// ========================================

function closeRemovePetModal() {

    document
        .getElementById(
            "remove-pet-modal"
        )
        ?.remove();


    document.body.classList.remove(
        "client-modal-open"
    );

}


function openRemovePetModal() {

    if (
        !editingPet
    ) {
        return;
    }


    closeRemovePetModal();


    const petName =
        editingPet.name ||
        "this pet";


    const overlay =
        document.createElement(
            "div"
        );


    overlay.id =
        "remove-pet-modal";


    overlay.className =
        "remove-pet-modal";


    overlay.innerHTML =
        `
            <div
                class="remove-pet-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="remove-pet-title"
            >

                <div class="remove-pet-header">

                    <div>

                        <span class="remove-pet-eyebrow">
                            Remove Pet
                        </span>

                        <h3 id="remove-pet-title">
                            Remove ${escapeHtml(
                                petName
                            )}?
                        </h3>

                    </div>


                    <button
                        type="button"
                        class="remove-pet-close"
                        data-remove-pet-close
                        aria-label="Close remove pet window"
                    >
                        ×
                    </button>

                </div>


                <div class="remove-pet-summary">

                    <strong>
                        ${escapeHtml(
                            petName
                        )}
                    </strong>

                    <span>
                        This pet will be removed from your household
                        and future booking options.
                    </span>

                </div>


                <div class="remove-pet-warning">

                    <strong>
                        What happens next
                    </strong>

                    <p>
                        Any upcoming services scheduled only for
                        ${escapeHtml(
                            petName
                        )} will also be cancelled.
                    </p>

                    <p>
                        If ${escapeHtml(
                            petName
                        )} is part of a multi-pet booking,
                        the other pets will remain scheduled.
                    </p>

                    <p>
                        Past service history will be kept.
                    </p>

                </div>


                <p class="remove-pet-note">
                    This removes the pet from your active household.
                </p>


                <div class="remove-pet-actions">

                    <button
                        type="button"
                        class="secondary-button"
                        data-remove-pet-close
                    >
                        Keep Pet
                    </button>


                    <button
                        type="button"
                        class="remove-pet-confirm"
                        data-remove-pet-confirm
                    >
                        Remove Pet
                    </button>

                </div>

            </div>
        `;


    document.body.appendChild(
        overlay
    );


    overlay.addEventListener(
        "click",
        async event => {

            if (
                event.target ===
                overlay
            ) {

                closeRemovePetModal();

                return;

            }


            if (
                event.target.closest(
                    "[data-remove-pet-close]"
                )
            ) {

                closeRemovePetModal();

                return;

            }


            const confirmButton =
                event.target.closest(
                    "[data-remove-pet-confirm]"
                );


            if (
                !confirmButton
            ) {
                return;
            }


            const message =
                document.getElementById(
                    "pet-form-message"
                );


            confirmButton.disabled =
                true;


            confirmButton.textContent =
                "Removing...";


            if (
                message
            ) {

                message.textContent =
                    "";

            }


            try {

                const {
                    data,
                    error
                } =
                    await supabaseClient
                        .rpc(
                            "remove_pet_from_household",
                            {
                                p_pet_id:
                                    editingPet.id
                            }
                        );


                if (
                    error
                ) {

                    throw error;

                }


                const result =
                    Array.isArray(data)
                        ? data[0]
                        : data;


                console.log(
                    "Pet removal result:",
                    result
                );


                closeRemovePetModal();


                closePetForm();


                await refreshPets();


                // ========================================
                // REFRESH UPCOMING SERVICES
                // ========================================

                await loadDashboard();

            }
            catch (error) {

                console.error(
                    "Remove pet error:",
                    error
                );


                if (
                    message
                ) {

                    message.textContent =
                        "We couldn't remove this pet. Please try again.";

                }


                confirmButton.disabled =
                    false;


                confirmButton.textContent =
                    "Remove Pet";

            }

        }
    );


    document.body.classList.add(
        "client-modal-open"
    );


    overlay
        .querySelector(
            "[data-remove-pet-confirm]"
        )
        ?.focus();

}


removePetButton
    ?.addEventListener(
        "click",
        () => {

            openRemovePetModal();

        }
    );

// ========================================
// PET PHOTO INPUT
// ========================================

const petPhotoInput =
    document.getElementById(
        "pet-photo-input"
    );


if (petPhotoInput) {

        petPhotoInput.addEventListener(
        "change",
        async event => {

            const file =
                event.target.files[0];


            const message =
                document.getElementById(
                    "pet-form-message"
                );


            if (!file) {

                pendingPetPhotoFile =
                    null;

                return;

            }


            if (
                !ALLOWED_PHOTO_TYPES.includes(
                    file.type
                )
            ) {

                petPhotoInput.value = "";
            message.textContent = "Please choose a JPG, PNG, or WebP image.";
            window.PisFormErrors?.fromPageMessage(petPhotoInput);
            return;

            }


            if (
                file.size >
                MAX_PHOTO_ORIGINAL_SIZE
            ) {

                petPhotoInput.value = "";
            message.textContent = "That photo is too large to open here. Choose a different one.";
            window.PisFormErrors?.fromPageMessage(petPhotoInput);
            return;

            }


                        // Drag and zoom inside a circle first (photo-cover.js); Cancel keeps the old photo.
            let cropped = file;
            try {
                cropped = window.PisCover?.cropFile ? await window.PisCover.cropFile(file, { title: "Adjust Your Pet's Photo" }) : file;
            } catch (error) {
                cropped = file;
                console.warn("Photo crop:", error?.message || error);
            }
            if (!cropped) {
                petPhotoInput.value = "";
                return;
            }
            // Normally this is a small square by now. If the photo could not be shrunk at all, a big one stops here.
            if (cropped.size > MAX_PHOTO_SIZE) {
                petPhotoInput.value = "";
                message.textContent = "We couldn't shrink that photo. Choose a different one.";
                window.PisFormErrors?.fromPageMessage(petPhotoInput);
                return;
            }

            pendingPetPhotoFile =
                cropped;

            clearPetPhotoPreviewUrl();

            petPhotoPreviewObjectUrl =
                URL.createObjectURL(
                    cropped
                );


            document.getElementById(
                "pet-photo-preview"
            ).src =
                petPhotoPreviewObjectUrl;

        }
    );

}

// ========================================
// SAVE PET
// ========================================

if (petForm) {

    petForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            const message =
                document.getElementById(
                    "pet-form-message"
                );


            const saveButton =
                document.getElementById(
                    "save-pet-button"
                );


            const nameField =
                document.getElementById(
                    "pet-name"
                );


            const breedField =
                document.getElementById(
                    "pet-breed"
                );


            // ========================================
            // NORMALIZE PET VALUES
            // ========================================

            const name =
                formatProperName(
                    nameField?.value
                );


            const breed =
                breedField?.value
                    ? formatProperName(
                        breedField.value
                    )
                    : null;


            // ========================================
            // PUT CLEAN VALUES BACK IN FORM
            // ========================================

            if (nameField) {

                nameField.value =
                    name;

            }


            if (breedField) {

                breedField.value =
                    breed || "";

            }


            if (!name) {
            message.textContent = "Please enter your pet's name.";
            if (nameField) window.PisFormErrors?.fromPageMessage(nameField);
            return;
        }


            const payload = {

                name,

                breed,

                gender:
                    valueOrNull(
                        "pet-gender"
                    ),

                birthday:
                    valueOrNull(
                        "pet-birthday"
                    ),

                feeding_notes:
                    valueOrNull(
                        "pet-feeding-notes"
                    ),

                care_notes:
                    valueOrNull(
                        "pet-care-notes"
                    )

            };


            saveButton.disabled =
                true;


            saveButton.textContent =
                "Saving...";


            try {

                let savedPet;


                if (
                    editingPet
                ) {

                    const {
                        data,
                        error
                    } =
                        await supabaseClient
                            .from("pets")
                            .update(
                                payload
                            )
                            .eq(
                                "id",
                                editingPet.id
                            )
                            .eq(
                                "client_id",
                                currentUser.id
                            )
                            .select()
                            .single();


                    if (error) {
                        throw error;
                    }


                    savedPet =
                        data;

                } else {

                    const {
                        data,
                        error
                    } =
                        await supabaseClient
                            .from("pets")
                            .insert({

                                ...payload,

                                client_id:
                                    currentUser.id

                            })
                            .select()
                            .single();


                    if (error) {
                        throw error;
                    }


                    savedPet =
                        data;

                }


                if (
                    pendingPetPhotoFile
                ) {

                    const oldPhotoPath =
                        editingPet
                            ?.photo_path ||
                        null;


                    const newPhotoPath =
                        await uploadPetPhoto(
                            savedPet.id,
                            pendingPetPhotoFile
                        );


                    const {
                        error
                    } =
                        await supabaseClient
                            .from("pets")
                            .update({

                                photo_path:
                                    newPhotoPath

                            })
                            .eq(
                                "id",
                                savedPet.id
                            )
                            .eq(
                                "client_id",
                                currentUser.id
                            );


                    if (error) {

                        throw error;

                    }


                    if (
                        oldPhotoPath &&
                        oldPhotoPath !==
                            newPhotoPath
                    ) {

                        await supabaseClient
                            .storage
                            .from(
                                PET_PHOTO_BUCKET
                            )
                            .remove([
                                oldPhotoPath
                            ]);

                    }

                }


                await refreshPets();


                closePetForm();

            } catch (
                error
            ) {

                console.error(
                    "Pet save error:",
                    error
                );


                message.textContent =
                    "We couldn't save your pet.";

            } finally {

                saveButton.disabled =
                    false;


                saveButton.textContent =
                    editingPet
                        ? "Save Changes"
                        : "Save Pet";

            }

        }
    );

}


// ========================================
// UPLOAD PET PHOTO
// ========================================

async function uploadPetPhoto(
    petId,
    file
) {

    const extension =
        getFileExtensionForMime(
            file.type
        );


    const filePath =
        `${currentUser.id}/${petId}/${crypto.randomUUID()}.${extension}`;


    const {
        error
    } =
        await supabaseClient
            .storage
            .from(
                PET_PHOTO_BUCKET
            )
            .upload(
                filePath,
                file,
                {
                    cacheControl: "3600",
                    upsert: false,
                    contentType: file.type
                }
            );


    if (error) {

        throw error;

    }


    return filePath;

}


// ========================================
// REFRESH PETS
// ========================================

async function refreshPets(background = false) {

    const {
        data,
        error
    } =
        await supabaseClient
            .from("pets")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .eq(
                "active",
                true
            )
            .order(
                "created_at",
                {
                    ascending: true
                }
            );


    if (error) {

        console.error(
            "Refresh pets error:",
            error
        );

        return;

    }


    currentPets =
        data || [];


    // keep the photo links that are still good (each photo file has its own name, so a new
    // photo gets a new link); drop the ones for photos no longer on file
    const petPhotoPaths =
        new Set(currentPets.map(pet => pet.photo_path).filter(Boolean));
    for (const path of [...petPhotoUrlCache.keys()]) {
        if (!petPhotoPaths.has(path)) {
            petPhotoUrlCache.delete(path);
            petPhotoUrlAt.delete(path);
        }
    }

    await loadPetStats();

    if (background && window.PawsLiveSync?.deferForms('#pet-form-panel', 'pets')) return;

    await renderPets();

    // Recheck after the async render: a booking may have opened meanwhile.
    if (background && window.PawsLiveSync?.deferForms('#booking-form', 'pets')) return;

    populateBookingPets();

    renderAdditionalPets();

}

// ========================================
// BOOKING PETS
// ========================================

const bookingPetSelect =
    document.getElementById(
        "booking-pet"
    );


function populateBookingPets() {

    if (!bookingPetSelect) {
        return;
    }


    const previous =
        bookingPetSelect.value;


    bookingPetSelect.innerHTML =
        `
            <option value="">
                Select your pet
            </option>
        `;


    currentPets.forEach(
        pet => {

            const option =
                document.createElement(
                    "option"
                );


            option.value =
                pet.id;


            option.textContent =
                pet.name;


            bookingPetSelect.appendChild(
                option
            );

        }
    );


    if (
        currentPets.some(
            pet =>
                String(pet.id) ===
                String(previous)
        )
    ) {

        bookingPetSelect.value =
            previous;

    }

}


bookingPetSelect
    ?.addEventListener(
        "change",
        () => {

            renderAdditionalPets();

            updateBookingTotal();

        }
    );


// ========================================
// SERVICE TYPE
// ========================================

const serviceTypeSelect =
    document.getElementById(
        "service-type"
    );


const serviceOptionSelect =
    document.getElementById(
        "service-option"
    );


const bookingTime =
    document.getElementById(
        "booking-time"
    );


serviceTypeSelect
    ?.addEventListener(
        "change",
        () => {

            handleServiceTypeChange();


            if (
                !serviceTypeSelect.value
            ) {
                return;
            }


            // ========================================
            // DOG BOARDING
            // ========================================

            if (
                serviceTypeSelect.value ===
                "Dog Boarding"
            ) {

                const boardingSection =
                    document.getElementById(
                        "boarding-booking"
                    );


                window.setTimeout(
                    () => {

                        scrollBookingFieldIntoView(
                            boardingSection
                        );

                    },
                    120
                );


                return;

            }


            // ========================================
            // NORMAL SERVICES
            // ========================================

            window.setTimeout(
                () => {

                    scrollBookingFieldIntoView(
                        serviceOptionSelect
                    );

                },
                120
            );

        }
    );


// ========================================
// ADDITIONAL PETS
// ========================================

function renderAdditionalPets() {

    const wrapper =
        document.getElementById(
            "additional-pets-wrapper"
        );


    const list =
        document.getElementById(
            "additional-pets-list"
        );


    const help =
        document.getElementById(
            "additional-pets-help"
        );


    if (
        !wrapper ||
        !list ||
        !help
    ) {
        return;
    }


    const primaryPetId =
        Number(
            bookingPetSelect?.value
        );


    if (
        !primaryPetId ||
        currentPets.length < 2
    ) {

        wrapper.style.display =
            "none";


        list.innerHTML =
            "";


        help.textContent =
            "";


        return;

    }


    const previouslySelected =
        new Set(
            Array.from(
                document.querySelectorAll(
                    ".additional-pet-checkbox:checked"
                )
            )
                .map(
                    item =>
                        Number(item.value)
                )
        );


    const availablePets =
        currentPets.filter(
            pet =>
                Number(pet.id) !==
                primaryPetId
        );


    list.innerHTML =
        availablePets
            .map(
                pet => {

                    const checked =
                        previouslySelected.has(
                            Number(pet.id)
                        )
                            ? "checked"
                            : "";


                    return `
                        <label class="additional-pet-option">

                            <span class="additional-pet-main">

                                <input
                                    type="checkbox"
                                    class="additional-pet-checkbox"
                                    value="${pet.id}"
                                    ${checked}
                                >

                                <span>
                                    ${escapeHtml(pet.name)}
                                </span>

                            </span>

                            <span class="additional-pet-fee">
                                ${getAdditionalPetLabel()}
                            </span>

                        </label>
                    `;

                }
            )
            .join("");


    wrapper.style.display =
        "block";


    list
        .querySelectorAll(
            ".additional-pet-checkbox"
        )
        .forEach(
            checkbox => {

                checkbox.addEventListener(
                    "change",
                    updateBookingTotal
                );

            }
        );


    updateAdditionalPetsHelp();

}


function getAdditionalPetLabel() {

    const serviceType =
        serviceTypeSelect?.value;


    // ========================================
    // WALKING / DROP-IN
    // ========================================

    if (
        serviceType ===
            "Dog Walking" ||
        serviceType ===
            "Drop-In Visit"
    ) {

        const pricing =
            getServicePrice(
                serviceType,
                serviceOptionSelect?.value
            );


        const fee =
            Number(
                pricing?.additional_pet_fee
            ) || 0;


        return fee > 0
            ? `+$${formatServicePrice(
                fee
            )} / visit`
            : "Included";

    }


    // ========================================
    // PET SITTING
    // ========================================

    if (
        serviceType ===
        "Pet Sitting"
    ) {

        return "Included";

    }


    // ========================================
    // DOG BOARDING
    // ========================================

    if (
        serviceType ===
        "Dog Boarding"
    ) {

        const pricing =
            getServicePrice(
                "Dog Boarding"
            );


        const nightlyPrice =
            Number(
                pricing?.base_price
            ) || 0;


        return nightlyPrice > 0
            ? `+$${formatServicePrice(
                nightlyPrice
            )} / night`
            : "Additional pet";

    }


    return "Optional";

}


function updateAdditionalPetsHelp() {

    const help =
        document.getElementById(
            "additional-pets-help"
        );


    if (!help) {
        return;
    }


    const serviceType =
        serviceTypeSelect?.value;


    // ========================================
    // DOG WALKING
    // ========================================

    if (
        serviceType ===
        "Dog Walking"
    ) {

        const pricing =
            getServicePrice(
                "Dog Walking",
                serviceOptionSelect?.value
            );


        const fee =
            Number(
                pricing?.additional_pet_fee
            ) || 0;


        help.textContent =
            fee > 0
                ? `Each additional dog is $${formatServicePrice(
                    fee
                )} per walk.`
                : "Additional dogs are included at no additional charge.";


        return;

    }


    // ========================================
    // DROP-IN
    // ========================================

    if (
        serviceType ===
        "Drop-In Visit"
    ) {

        const pricing =
            getServicePrice(
                "Drop-In Visit",
                serviceOptionSelect?.value
            );


        const fee =
            Number(
                pricing?.additional_pet_fee
            ) || 0;


        help.textContent =
            fee > 0
                ? `Each additional pet is $${formatServicePrice(
                    fee
                )} per drop-in visit.`
                : "Additional pets are included at no additional charge.";


        return;

    }


    // ========================================
    // PET SITTING
    // ========================================

    if (
        serviceType ===
        "Pet Sitting"
    ) {

        help.textContent =
            "Additional pets are included at no additional charge.";


        return;

    }


    // ========================================
    // DOG BOARDING
    // ========================================

    if (
        serviceType ===
        "Dog Boarding"
    ) {

        const pricing =
            getServicePrice(
                "Dog Boarding"
            );


        const nightlyPrice =
            Number(
                pricing?.base_price
            ) || 0;


        help.textContent =
            nightlyPrice > 0
                ? `Boarding is $${formatServicePrice(
                    nightlyPrice
                )} per pet, per night.`
                : "Boarding pricing is currently unavailable.";


        return;

    }


    help.textContent =
        "Select any other pets included in this service.";

}


function getSelectedAdditionalPetIds() {

    return Array.from(
        document.querySelectorAll(
            ".additional-pet-checkbox:checked"
        )
    )
        .map(
            checkbox =>
                Number(
                    checkbox.value
                )
        );

}


function getSelectedPetCount() {

    if (
        !Number(
            bookingPetSelect?.value
        )
    ) {

        return 0;

    }


    return 1 +
        getSelectedAdditionalPetIds()
            .length;

}

// ========================================
// BOOKING OPEN / CLOSE
// ========================================

const bookingSection =
    document.getElementById(
        "booking-section"
    );


document
    .getElementById(
        "request-walk-button"
    )
    ?.addEventListener(
        "click",
        async () => {


            const message =
                document.getElementById(
                    "booking-message"
                );


            try {


                // ========================================
                // FORCE MOBILE REQUEST SERVICE
                // INTO SERVICES SCREEN
                // ========================================

                if (
                    mobileAppNavigationQuery.matches
                ) {


                    closeClientMessaging();


                    setMobileAppScreen(
                        "services"
                    );


                    setActiveMobileAppTab(
                        "services"
                    );

                }


                // ========================================
                // LOAD CURRENT PRICING
                // ========================================

                if (
                    currentServicePrices
                        .length ===
                    0
                ) {


                    if (message) {

                        message.textContent =
                            "Loading current service pricing...";

                    }


                    await loadMyServicePrices();

                }


                if (message) {

                    message.textContent =
                        "";

                }


                // ========================================
                // OPEN REQUEST SERVICE
                // ========================================

                bookingSection.style.display =
                    "block";


                renderBookingCalendar();

                renderAdditionalPets();

                updateBookingTotal();


                /*
                 * Wait until the booking section has
                 * actually been painted before positioning
                 * the first field.
                 */

                window.requestAnimationFrame(
                    () => {


                        window.requestAnimationFrame(
                            () => {


                                scrollBookingFieldIntoView(
                                    bookingPetSelect
                                );


                            }
                        );


                    }
                );


            }
            catch (error) {


                console.error(
                    "Unable to open booking pricing:",
                    error
                );


                if (message) {

                    message.textContent =
                        "We couldn't load current service pricing. Please try again.";

                }


            }


        }
    );


document
    .getElementById(
        "close-booking-button"
    )
    ?.addEventListener(
        "click",
        () => {


            bookingSection.style.display =
                "none";


        }
    );

// ========================================
// REPEAT LAST WEEK'S BOOKING
// ========================================

const repeatLastWeekBookingButton =
    document.getElementById(
        "repeat-last-week-booking-button"
    );


const repeatLastWeekBookingMessage =
    document.getElementById(
        "repeat-last-week-booking-message"
    );


let repeatLastWeekPattern =
    null;


// ========================================
// GET PET NAME
// ========================================

function getRepeatBookingPetName(
    petId
) {

    return (
        currentPets.find(
            pet =>
                Number(
                    pet.id
                ) ===
                Number(
                    petId
                )
        )?.name ||
        "Pet"
    );

}


// ========================================
// GET CURRENT BOOKING PET IDS
// ========================================

function getRepeatBookingPetIds() {

    const primaryPetId =
        Number(
            bookingPetSelect?.value
        );


    if (
        !primaryPetId
    ) {

        return [];

    }


    return [
        primaryPetId,
        ...getSelectedAdditionalPetIds()
    ];

}


// ========================================
// GET VISIT PET IDS
// ========================================

function getRepeatVisitPetIds(
    visit
) {

    return getPetsForVisit(
        visit
    )
        .map(
            pet =>
                Number(
                    pet.id
                )
        );

}


// ========================================
// VISIT CONTAINS SELECTED PETS
// ========================================

function repeatVisitContainsPets(
    visit,
    selectedPetIds
) {

    const visitPetIds =
        new Set(
            getRepeatVisitPetIds(
                visit
            )
        );


    return selectedPetIds.every(
        petId =>
            visitPetIds.has(
                Number(
                    petId
                )
            )
    );

}


// ========================================
// NORMALIZE REPEAT SERVICE TYPE
// ========================================

function getRepeatVisitServiceType(
    visit
) {

    const storedServiceType =
        String(
            visit?.service_type ||
            ""
        )
            .trim()
            .toLowerCase()
            .replace(
                /_/g,
                " "
            );


    const serviceName =
        String(
            visit?.service_name ||
            ""
        )
            .trim()
            .toLowerCase();


    if (
        storedServiceType ===
            "dog walking" ||
        serviceName.includes(
            "dog walking"
        )
    ) {

        return "Dog Walking";

    }


    if (
        storedServiceType ===
            "drop in" ||
        storedServiceType ===
            "drop in visit" ||
        serviceName.includes(
            "drop-in"
        ) ||
        serviceName.includes(
            "drop in"
        )
    ) {

        return "Drop-In Visit";

    }


    return "";

}


// ========================================
// GET REPEAT SERVICE OPTION
// ========================================

function getRepeatVisitServiceOption(
    visit
) {

    const serviceName =
        String(
            visit?.service_name ||
            ""
        );


    const durationMatch =
        serviceName.match(
            /\b(15|30|60)\s*minutes?\b/i
        );


    if (
        !durationMatch
    ) {

        return "";

    }


    return `${durationMatch[1]} Minutes`;

}


// ========================================
// GET PREVIOUS WEEK RANGE
// ========================================

function getRepeatPreviousWeekRange() {

    const today =
        getLocalDateString();


    const currentWeekStart =
        getWeekKey(
            today
        );


    const previousWeekStart =
        addDaysToDateString(
            currentWeekStart,
            -7
        );


    const previousWeekEnd =
        addDaysToDateString(
            previousWeekStart,
            6
        );


    return {
        today,
        currentWeekStart,
        previousWeekStart,
        previousWeekEnd
    };

}


// ========================================
// FIND REPEATABLE LAST-WEEK PATTERN
// ========================================

function findRepeatLastWeekPattern() {

    const selectedPetIds =
        getRepeatBookingPetIds();


    if (
        selectedPetIds.length ===
        0
    ) {

        return {
            status:
                "no_pet"
        };

    }


    const {
        previousWeekStart,
        previousWeekEnd
    } =
        getRepeatPreviousWeekRange();


    // ========================================
    // LAST WEEK'S VISITS FOR ALL
    // CURRENTLY SELECTED PETS
    // ========================================

    const matchingVisits =
        currentVisits
            .filter(
                visit => {


                    const status =
                        String(
                            visit.status ||
                            ""
                        )
                            .trim()
                            .toLowerCase();


                    if (
                        status ===
                        "cancelled"
                    ) {

                        return false;

                    }


                    if (
                        visit.visit_date <
                            previousWeekStart ||
                        visit.visit_date >
                            previousWeekEnd
                    ) {

                        return false;

                    }


                    if (
                        !visit.time_window
                    ) {

                        return false;

                    }


                    if (
                        !TIME_WINDOWS.some(
                            window =>
                                window.value ===
                                visit.time_window
                        )
                    ) {

                        return false;

                    }


                    return repeatVisitContainsPets(
                        visit,
                        selectedPetIds
                    );

                }
            )
            .map(
                visit => ({

                    visit,

                    serviceType:
                        getRepeatVisitServiceType(
                            visit
                        ),

                    serviceOption:
                        getRepeatVisitServiceOption(
                            visit
                        )

                })
            )
            .filter(
                item =>
                    item.serviceType &&
                    item.serviceOption
            )
            .sort(
                (
                    first,
                    second
                ) => {


                    const dateComparison =
                        first.visit
                            .visit_date
                            .localeCompare(
                                second.visit
                                    .visit_date
                            );


                    if (
                        dateComparison !==
                        0
                    ) {

                        return dateComparison;

                    }


                    return compareClientVisits(
                        first.visit,
                        second.visit
                    );

                }
            );


    if (
        matchingVisits.length ===
        0
    ) {

        return {
            status:
                "none"
        };

    }


    // ========================================
    // REQUIRE ONE CONSISTENT SERVICE
    // + DURATION FOR THIS QUICK REPEAT
    // ========================================

    const bookingPatterns =
        new Map();


    matchingVisits.forEach(
        item => {


            const key =
                `${item.serviceType}|${item.serviceOption}`;


            if (
                !bookingPatterns.has(
                    key
                )
            ) {

                bookingPatterns.set(
                    key,
                    []
                );

            }


            bookingPatterns
                .get(
                    key
                )
                .push(
                    item.visit
                );

        }
    );


    if (
        bookingPatterns.size >
        1
    ) {

        return {
            status:
                "multiple_patterns"
        };

    }


    const [
        patternKey,
        visits
    ] =
        Array.from(
            bookingPatterns.entries()
        )[0];


    const [
        serviceType,
        serviceOption
    ] =
        patternKey.split(
            "|"
        );


    return {

        status:
            "ready",

        serviceType,

        serviceOption,

        visits,

        selectedPetIds,

        previousWeekStart

    };

}


// ========================================
// UPDATE REPEAT BUTTON STATE
// ========================================

function updateRepeatLastWeekBookingState() {

    if (
        !repeatLastWeekBookingButton
    ) {

        return;

    }


    const repeatWrapper =
        repeatLastWeekBookingButton.closest(
            ".repeat-last-week-booking"
        );


    const primaryPetId =
        Number(
            bookingPetSelect?.value
        );


    // ========================================
    // NO PRIMARY PET
    // ========================================

    if (
        !primaryPetId
    ) {

        repeatLastWeekPattern =
            null;


        repeatLastWeekBookingButton.disabled =
            true;


        if (
            repeatWrapper
        ) {

            repeatWrapper.style.display =
                "none";

        }


        if (
            repeatLastWeekBookingMessage
        ) {

            repeatLastWeekBookingMessage
                .textContent =
                    "";

            repeatLastWeekBookingMessage
                .style
                .display =
                    "none";

        }


        return;

    }


    // ========================================
    // PRIMARY PET SELECTED
    // ========================================

    if (
        repeatWrapper
    ) {

        repeatWrapper.style.display =
            "block";

    }


    // ========================================
    // CURRENT VISITS ALREADY SELECTED
    // ========================================
    //
    // If the client checks an additional pet
    // after dates are already loaded, the pet
    // is simply included on the current booking.
    //
    // Existing dates / times stay untouched.
    // ========================================

    if (
        selectedVisits.length >
        0
    ) {

        repeatLastWeekPattern =
            null;


        repeatLastWeekBookingButton.disabled =
            true;


        const additionalPetIds =
            getSelectedAdditionalPetIds();


        if (
            repeatLastWeekBookingMessage
        ) {

            if (
                additionalPetIds.length >
                0
            ) {

                const petNames =
                    additionalPetIds
                        .map(
                            petId =>
                                getRepeatBookingPetName(
                                    petId
                                )
                        )
                        .join(
                            ", "
                        );


                repeatLastWeekBookingMessage
                    .textContent =
                        `${petNames} will be included on all ${selectedVisits.length} selected ${
                            selectedVisits.length ===
                            1
                                ? "visit"
                                : "visits"
                        }.`;

                repeatLastWeekBookingMessage
                    .style
                    .display =
                        "block";

            } else {

                repeatLastWeekBookingMessage
                    .textContent =
                        "";

                repeatLastWeekBookingMessage
                    .style
                    .display =
                        "none";

            }

        }


        return;

    }


    // ========================================
    // CHECK LAST WEEK
    // ========================================

    repeatLastWeekPattern =
        findRepeatLastWeekPattern();


    // ========================================
    // VALID REPEAT PATTERN
    // ========================================

    if (
        repeatLastWeekPattern.status ===
        "ready"
    ) {

        repeatLastWeekBookingButton.disabled =
            false;


        if (
            repeatLastWeekBookingMessage
        ) {

            const petNames =
                repeatLastWeekPattern
                    .selectedPetIds
                    .map(
                        petId =>
                            getRepeatBookingPetName(
                                petId
                            )
                    )
                    .join(
                        " + "
                    );


            repeatLastWeekBookingMessage
                .textContent =
                    `${petNames} ${
                        repeatLastWeekPattern
                            .selectedPetIds
                            .length ===
                        1
                            ? "has"
                            : "have"
                    } ${repeatLastWeekPattern.visits.length} ${
                        repeatLastWeekPattern
                            .visits
                            .length ===
                        1
                            ? "visit"
                            : "visits"
                    } from last week ready to repeat.`;

            repeatLastWeekBookingMessage
                .style
                .display =
                    "block";

        }


        return;

    }


    // ========================================
    // NO VALID REPEAT PATTERN
    // ========================================

    repeatLastWeekBookingButton.disabled =
        true;


    if (
        repeatLastWeekBookingMessage
    ) {

        const selectedPetNames =
            getRepeatBookingPetIds()
                .map(
                    petId =>
                        getRepeatBookingPetName(
                            petId
                        )
                )
                .join(
                    " + "
                );


        if (
            repeatLastWeekPattern.status ===
            "multiple_patterns"
        ) {

            repeatLastWeekBookingMessage
                .textContent =
                    "Last week used more than one service or duration. Please build this booking manually.";

        } else {

            repeatLastWeekBookingMessage
                .textContent =
                    `No shared repeatable bookings were found last week for ${selectedPetNames}.`;

        }


        repeatLastWeekBookingMessage
            .style
            .display =
                "block";

    }

}


// ========================================
// PRIMARY PET CHANGE
// ========================================

bookingPetSelect
    ?.addEventListener(
        "change",
        () => {

            window.setTimeout(
                updateRepeatLastWeekBookingState,
                0
            );

        }
    );


// ========================================
// ADDITIONAL PET CHANGE
// ========================================

document
    .getElementById(
        "additional-pets-list"
    )
    ?.addEventListener(
        "change",
        event => {


            if (
                !event.target.closest(
                    ".additional-pet-checkbox"
                )
            ) {

                return;

            }


            updateBookingTotal();


            // ========================================
            // REFRESH SELECTED VISIT PETS
            // ========================================

            renderSelectedDates();


            updateRepeatLastWeekBookingState();

        }
    );

// ========================================
// INITIAL BUTTON STATE
// ========================================

if (
    repeatLastWeekBookingButton
) {

    repeatLastWeekBookingButton.disabled =
        true;


    updateRepeatLastWeekBookingState();

}


// ========================================
// REPEAT LAST WEEK CLICK
// ========================================

repeatLastWeekBookingButton
    ?.addEventListener(
        "click",
        async () => {


            // ========================================
            // IF VISITS ALREADY EXIST
            // DON'T OVERWRITE THEM
            // ========================================

            if (
                selectedVisits.length >
                0
            ) {

                if (
                    repeatLastWeekBookingMessage
                ) {

                    repeatLastWeekBookingMessage
                        .textContent =
                            "Your selected visits are already loaded. Additional pets will be included on those visits.";

                    repeatLastWeekBookingMessage
                        .style
                        .display =
                            "block";

                }


                return;

            }


            const pattern =
                findRepeatLastWeekPattern();


            if (
                pattern.status !==
                "ready"
            ) {

                updateRepeatLastWeekBookingState();

                return;

            }


            repeatLastWeekBookingButton.disabled =
                true;


            if (
                repeatLastWeekBookingMessage
            ) {

                repeatLastWeekBookingMessage
                    .textContent =
                        "Loading last week's schedule...";

                repeatLastWeekBookingMessage
                    .style
                    .display =
                        "block";

            }


            try {


                // ========================================
                // AUTO-FILL SERVICE TYPE
                // ========================================

                serviceTypeSelect.value =
                    pattern.serviceType;


                handleServiceTypeChange();


                // ========================================
                // AUTO-FILL DURATION
                // ========================================

                serviceOptionSelect.value =
                    pattern.serviceOption;


                // ========================================
                // BUILD REPEATED VISITS
                // ========================================

                const {
                    today,
                    currentWeekStart
                } =
                    getRepeatPreviousWeekRange();


                const buildRepeatedVisits =
                    weekStart =>
                        pattern.visits.map(
                            visit => {


                                const sourceDate =
                                    parseLocalDate(
                                        visit.visit_date
                                    );


                                const sourceWeekStart =
                                    parseLocalDate(
                                        pattern.previousWeekStart
                                    );


                                const dayOffset =
                                    Math.round(
                                        (
                                            sourceDate -
                                            sourceWeekStart
                                        ) /
                                        86400000
                                    );


                                return {

                                    date:
                                        addDaysToDateString(
                                            weekStart,
                                            dayOffset
                                        ),

                                    timeWindow:
                                        visit.time_window

                                };

                            }
                        );


                let targetWeekStart =
                    currentWeekStart;


                let repeatedVisits =
                    buildRepeatedVisits(
                        targetWeekStart
                    );


                // ========================================
                // IF PART OF THIS WEEK ALREADY PASSED,
                // MOVE THE WHOLE PATTERN TO NEXT WEEK
                // ========================================

                if (
                    repeatedVisits.some(
                        visit =>
                            visit.date <
                            today
                    )
                ) {

                    targetWeekStart =
                        addDaysToDateString(
                            currentWeekStart,
                            7
                        );


                    repeatedVisits =
                        buildRepeatedVisits(
                            targetWeekStart
                        );

                }


                // ========================================
                // REMOVE DUPLICATE VISITS
                // ========================================

                const uniqueRepeatedVisits =
                    [];


                const repeatedVisitKeys =
                    new Set();


                repeatedVisits.forEach(
                    visit => {


                        const key =
                            `${visit.date}|${visit.timeWindow}`;


                        if (
                            repeatedVisitKeys.has(
                                key
                            )
                        ) {

                            return;

                        }


                        repeatedVisitKeys.add(
                            key
                        );


                        uniqueRepeatedVisits.push(
                            visit
                        );

                    }
                );


                // ========================================
                // SKIP ALREADY-BOOKED MATCHES
                // ========================================

                const selectedPetIds =
                    getRepeatBookingPetIds();


                const alreadyBookedKeys =
                    new Set(
                        currentVisits
                            .filter(
                                visit => {


                                    const status =
                                        String(
                                            visit.status ||
                                            ""
                                        )
                                            .trim()
                                            .toLowerCase();


                                    if (
                                        status ===
                                        "cancelled"
                                    ) {

                                        return false;

                                    }


                                    if (
                                        getRepeatVisitServiceType(
                                            visit
                                        ) !==
                                        pattern.serviceType
                                    ) {

                                        return false;

                                    }


                                    if (
                                        !visit.time_window
                                    ) {

                                        return false;

                                    }


                                    return repeatVisitContainsPets(
                                        visit,
                                        selectedPetIds
                                    );

                                }
                            )
                            .map(
                                visit =>
                                    `${visit.visit_date}|${visit.time_window}`
                            )
                    );


                const visitsToRepeat =
                    uniqueRepeatedVisits.filter(
                        visit =>
                            !alreadyBookedKeys.has(
                                `${visit.date}|${visit.timeWindow}`
                            )
                    );


                const skippedVisitCount =
                    uniqueRepeatedVisits.length -
                    visitsToRepeat.length;


                if (
                    visitsToRepeat.length ===
                    0
                ) {

                    if (
                        repeatLastWeekBookingMessage
                    ) {

                        repeatLastWeekBookingMessage
                            .textContent =
                                "Those visits are already booked.";

                    }


                    return;

                }


                // ========================================
                // LOAD ALL USED TIME WINDOWS
                // ========================================

                const repeatedTimeWindows =
                    [
                        ...new Set(
                            visitsToRepeat.map(
                                visit =>
                                    visit.timeWindow
                            )
                        )
                    ];


                await populatePreferredTimeWindows();


                document
                    .querySelectorAll(
                        ".booking-time-row-additional"
                    )
                    .forEach(
                        row => {

                            row.remove();

                        }
                    );


                populateBookingTimeSelect(
                    bookingTime,
                    repeatedTimeWindows[0] ||
                        ""
                );


                bookingTime.dataset.previousValue =
                    bookingTime.value ||
                    "";


                repeatedTimeWindows
                    .slice(1)
                    .forEach(
                        timeWindow => {

                            createAdditionalBookingTimeRow(
                                timeWindow
                            );

                        }
                    );


                lastSelectedTimeWindow =
                    bookingTime.value ||
                    repeatedTimeWindows[0] ||
                    "";


                // ========================================
                // LOAD EXACT DATE + TIME VISITS
                // ========================================

                selectedVisits =
                    visitsToRepeat.map(
                        visit => ({

                            date:
                                visit.date,

                            timeWindow:
                                visit.timeWindow

                        })
                    );


                sortSelectedBookingVisits();

                rebuildSelectedDatesFromVisits();


                // ========================================
                // MOVE CALENDAR TO REPEATED WEEK
                // ========================================

                const firstRepeatedDate =
                    parseLocalDate(
                        selectedVisits[0]
                            .date
                    );


                calendarYear =
                    firstRepeatedDate
                        .getFullYear();


                calendarMonth =
                    firstRepeatedDate
                        .getMonth();


                // ========================================
                // REFRESH UI
                // ========================================

                renderAdditionalPets();

                syncBookingTimeWindowControls();

                renderSelectedDates();

                renderBookingCalendar();

                updateBookingTotal();


                // ========================================
                // RUN EXISTING CAPACITY CHECK
                // ========================================

                await refreshPreferredTimeWindowAvailability();


                const unavailableCount =
                    selectedVisits.filter(
                        visit =>
                            hasSelectedVisitCapacityConflict(
                                visit.date,
                                visit.timeWindow
                            )
                    ).length;


                // ========================================
                // RESULT MESSAGE
                // ========================================

                if (
                    repeatLastWeekBookingMessage
                ) {


                    if (
                        unavailableCount >
                        0
                    ) {

                        repeatLastWeekBookingMessage
                            .textContent =
                                `${selectedVisits.length} ${
                                    selectedVisits.length ===
                                    1
                                        ? "visit"
                                        : "visits"
                                } repeated. ${unavailableCount} ${
                                    unavailableCount ===
                                    1
                                        ? "time is"
                                        : "times are"
                                } unavailable and marked below.`;

                    } else if (
                        skippedVisitCount >
                        0
                    ) {

                        repeatLastWeekBookingMessage
                            .textContent =
                                `${selectedVisits.length} ${
                                    selectedVisits.length ===
                                    1
                                        ? "visit"
                                        : "visits"
                                } repeated. ${skippedVisitCount} already-booked ${
                                    skippedVisitCount ===
                                    1
                                        ? "visit was"
                                        : "visits were"
                                } skipped.`;

                    } else {

                        repeatLastWeekBookingMessage
                            .textContent =
                                `${selectedVisits.length} ${
                                    selectedVisits.length ===
                                    1
                                        ? "visit"
                                        : "visits"
                                } repeated from last week.`;

                    }


                    repeatLastWeekBookingMessage
                        .style
                        .display =
                            "block";

                }


            }
            catch (
                error
            ) {

                console.error(
                    "Repeat last week booking error:",
                    error
                );


                if (
                    repeatLastWeekBookingMessage
                ) {

                    repeatLastWeekBookingMessage
                        .textContent =
                            "We couldn't repeat last week's booking. Please try again.";

                    repeatLastWeekBookingMessage
                        .style
                        .display =
                            "block";

                }

            }
            finally {

                updateRepeatLastWeekBookingState();

            }


        }
    );

// ========================================
// GUIDE USER TO NEXT BOOKING FIELD
// ========================================

function scrollBookingFieldIntoView(
    element
) {

    if (!element) {
        return;
    }


    /*
     * Desktop doesn't need the guided scrolling.
     * This is primarily for the smaller mobile
     * viewport where the form becomes long.
     */

    if (
        !window.matchMedia(
            "(max-width: 700px)"
        ).matches
    ) {

        return;

    }


    const prefersReducedMotion =
        window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;


    element.scrollIntoView({
        behavior:
            prefersReducedMotion
                ? "auto"
                : "smooth",

        block:
            "center",

        inline:
            "nearest"
    });


    /*
     * Focus after scrolling without asking the
     * browser to scroll a second time.
     *
     * We intentionally DO NOT automatically open
     * the native select menu.
     */

    window.setTimeout(
        () => {

            try {

                element.focus({
                    preventScroll: true
                });

            } catch (error) {

                element.focus();

            }

        },
        prefersReducedMotion
            ? 0
            : 260
    );

}

// ========================================
// SERVICE CHANGE
// ========================================

function handleServiceTypeChange() {

    const serviceType =
        serviceTypeSelect.value;


    const optionWrapper =
        document.getElementById(
            "service-option-wrapper"
        );


    const timeWrapper =
        document.getElementById(
            "time-window-wrapper"
        );


    const multiDate =
        document.getElementById(
            "multi-date-booking"
        );


    const boarding =
        document.getElementById(
            "boarding-booking"
        );


    // ========================================
    // RESET SELECTED VISITS
    // ========================================
    
    selectedVisits =
        [];
    
    
    selectedDates =
        [];
    
    
    selectedDateCapacityConflicts.clear();
    
    
    lastSelectedTimeWindow =
        "";
    
    
    clearTimeWindowConflictError();
    
    clearTimeWindowCapacityHelp();
    
    
    // ========================================
    // RESET MULTI-TIME ROWS
    // ========================================
    
    document
        .querySelectorAll(
            ".booking-time-row-additional"
        )
        .forEach(
            row => {
    
                row.remove();
    
            }
        );
    
    
    const addBookingTimeButton =
        document.getElementById(
            "add-booking-time-button"
        );
    
    
    const bookingTimeHelp =
        document.getElementById(
            "booking-time-help"
        );
    
    
    if (addBookingTimeButton) {
    
        addBookingTimeButton.style.display =
            "none";
    
        addBookingTimeButton.disabled =
            true;
    
    }
    
    
    if (bookingTimeHelp) {
    
        bookingTimeHelp.style.display =
            "none";
    
    }
    
    
    // ========================================
    // RESET BOOKING UI
    // ========================================
    
    multiDate.classList.remove(
        "boarding-calendar-hidden"
    );
    
    
    multiDate.hidden =
        false;
    
    
    renderSelectedDates();
    
    renderBookingCalendar();
    
    
    optionWrapper.style.display =
        "none";
    
    
    timeWrapper.style.display =
        "none";
    
    
    multiDate.style.display =
        "none";
    
    
    boarding.style.display =
        "none";
    
    
    serviceOptionSelect.innerHTML =
        `
            <option value="">
                Select an option
            </option>
        `;
    
    
    bookingTime.innerHTML =
        `
            <option value="">
                Select a time
            </option>
        `;
    
    
    bookingTime.dataset.previousValue =
        "";
    
    
    renderAdditionalPets();
    
    
    if (
        !serviceType
    ) {
    
        updateBookingTotal();
    
        return;
    
    }
    
    
    // ========================================
    // DOG BOARDING
    // ========================================
    
    if (
        serviceType ===
        "Dog Boarding"
    ) {
    
        const pricing =
            getServicePrice(
                "Dog Boarding"
            );
    
    
        const nightlyPrice =
            Number(
                pricing?.base_price
            ) || 0;
    
    
        const boardingPolicyPrice =
            document.getElementById(
                "boarding-policy-price"
            );
    
    
        if (
            boardingPolicyPrice
        ) {
    
            boardingPolicyPrice.textContent =
                nightlyPrice > 0
    
                    ? `VIP Overnight Boarding — $${formatServicePrice(
                        nightlyPrice
                    )} per pet / night`
    
                    : "VIP Overnight Boarding";
    
        }
    
    
        multiDate.classList.add(
            "boarding-calendar-hidden"
        );
    
    
        multiDate.hidden =
            true;
    
    
        multiDate.style.display =
            "none";
    
    
        boarding.style.display =
            "block";
    
    
        resetBoardingDates();
    
    
        renderAdditionalPets();
    
        updateBookingTotal();
    
    
        return;
    
    }
    
    
    // ========================================
    // STANDARD SERVICES
    // ========================================

    optionWrapper.style.display =
        "block";


    multiDate.style.display =
        "block";


    populateServiceOptions(
        serviceType
    );


    // ========================================
    // WALKING / DROP-IN
    // ========================================

    if (
        serviceType ===
            "Dog Walking" ||
        serviceType ===
            "Drop-In Visit"
    ) {

        timeWrapper.style.display =
            "block";


        populatePreferredTimeWindows();


        document.getElementById(
            "booking-date-help"
        ).textContent =
            "Select your preferred service dates.";

    }


    // ========================================
    // PET SITTING
    // ========================================

    if (
        serviceType ===
        "Pet Sitting"
    ) {

        document.getElementById(
            "booking-date-help"
        ).textContent =
            "Select one or more pet sitting dates.";

    }


    renderAdditionalPets();

    renderBookingCalendar();

    updateBookingTotal();

}

// ========================================
// SERVICE OPTIONS
// ========================================

function populateServiceOptions(
    serviceType
) {


    const config =
        SERVICE_CONFIG[
            serviceType
        ];


    document.getElementById(
        "service-option-label"
    ).textContent =
        config.optionLabel;


    serviceOptionSelect.innerHTML =
        `
            <option value="">
                Select ${config.optionLabel.toLowerCase()}
            </option>
        `;


    config.options.forEach(
        option => {


            const pricing =
                getServicePrice(
                    serviceType,
                    option.value
                );


            // ========================================
            // HIDE INACTIVE / UNAVAILABLE OPTION
            // ========================================

            if (
                !pricing
            ) {

                return;

            }


            const element =
                document.createElement(
                    "option"
                );


            const price =
                Number(
                    pricing.base_price
                );


            element.value =
                option.value;


                        element.textContent =
                `${String(option.value).replace(/\bMinutes?\b/, "Min")} — $${formatShortPrice(price)}`;


            element.dataset.price =
                String(
                    price
                );


            serviceOptionSelect.appendChild(
                element
            );

        }
    );

}


serviceOptionSelect
    ?.addEventListener(
        "change",
        () => {


            if (
                serviceTypeSelect.value ===
                "Pet Sitting"
            ) {

                populatePetSittingTimeBlocks();

            }


            if (
                serviceTypeSelect.value ===
                    "Dog Walking" ||
                serviceTypeSelect.value ===
                    "Drop-In Visit"
            ) {

                populatePreferredTimeWindows();

            }


            renderAdditionalPets();

            updateBookingTotal();


            if (
                !serviceOptionSelect.value
            ) {

                return;

            }


            window.setTimeout(
                () => {

                    scrollBookingFieldIntoView(
                        bookingTime
                    );

                },
                120
            );

        }
    );

// ========================================
// TIMES
// ========================================
//
// Dog Walking + Drop-In time windows are
// capacity-aware.
//
// The browser checks Supabase so clients can
// SEE whether their selected duration fits.
//
// IMPORTANT:
// create_service_booking() remains the final
// server-side authority and independently
// enforces capacity.
// ========================================

let preferredTimeAvailabilityRequestId =
    0;


// ========================================
// SELECTED VISIT CAPACITY STATE
// ========================================
//
// Capacity conflicts are now tracked by the
// exact DATE + TIME WINDOW pair.
//
// Example key:
//
// 2026-09-15|7:00 AM - 10:00 AM
//
// This allows:
//
// Monday 7:00 AM - 10:00 AM = available
//
// while:
//
// Monday 6:00 PM - 8:00 PM = full
//
// without incorrectly marking the entire
// date unavailable.
// ========================================

let selectedDateCapacityConflicts =
    new Set();


let lastSelectedTimeWindow =
    "";


// ========================================
// BUILD VISIT CAPACITY KEY
// ========================================

function getSelectedVisitCapacityKey(
    date,
    timeWindow
) {

    return `${date}|${timeWindow}`;

}


// ========================================
// CHECK VISIT CAPACITY CONFLICT
// ========================================

function hasSelectedVisitCapacityConflict(
    date,
    timeWindow
) {

    return selectedDateCapacityConflicts.has(
        getSelectedVisitCapacityKey(
            date,
            timeWindow
        )
    );

}


// ========================================
// REQUESTED SERVICE MINUTES
// ========================================

function getRequestedServiceMinutes() {

    const serviceOption =
        serviceOptionSelect?.value;


    switch (serviceOption) {

        case "15 Minutes":

            return 15;


        case "30 Minutes":

            return 30;


        case "60 Minutes":

            return 60;


        default:

            return null;

    }

}


// ========================================
// FORMAT SHORT CAPACITY DATE
// ========================================

function formatCapacityDate(
    dateString
) {

    if (!dateString) {
        return "";
    }


    const date =
        parseLocalDate(
            dateString
        );


    return date.toLocaleDateString(
        "en-US",
        {
            month: "short",
            day: "numeric"
        }
    );

}


// ========================================
// BUILD NORMAL TIME-WINDOW LABEL
// ========================================

function getPreferredTimeWindowLabel(
    window,
    pricing
) {

    let surcharge =
        0;


    if (
        window.surchargeType &&
        pricing
    ) {

        surcharge =
            Number(
                pricing[
                    window.surchargeType
                ]
            ) || 0;

    }


    return {

        surcharge,

                label:
            surcharge > 0
                ? `${shortTimeWindowLabel(window.label)} (+$${formatShortPrice(surcharge)})`
                : shortTimeWindowLabel(window.label)

    };

}


// ========================================
// TIME WINDOW CAPACITY HELP
// ========================================

function getTimeWindowCapacityHelp() {

    const wrapper =
        document.getElementById(
            "time-window-wrapper"
        );


    if (!wrapper) {
        return null;
    }


    let help =
        document.getElementById(
            "time-window-capacity-help"
        );


    if (!help) {

        help =
            document.createElement(
                "p"
            );


        help.id =
            "time-window-capacity-help";


        help.className =
            "booking-help";


        help.style.display =
            "none";


        wrapper.appendChild(
            help
        );

    }


    return help;

}


// ========================================
// CLEAR CAPACITY HELP
// ========================================

function clearTimeWindowCapacityHelp() {

    const help =
        getTimeWindowCapacityHelp();


    if (!help) {
        return;
    }


    help.textContent =
        "";


    help.style.display =
        "none";

}


// ========================================
// SHOW PARTIAL AVAILABILITY HELP
// ========================================

function showTimeWindowCapacityHelp() {

    const help =
        getTimeWindowCapacityHelp();


    if (!help) {
        return;
    }


    help.textContent =
        "Some time windows are unavailable on specific selected dates. Remove the unavailable date or choose another available time window.";


    help.style.display =
        "block";

}


// ========================================
// TIME WINDOW CONFLICT ERROR
// ========================================
//
// Uses the SAME booking-field-error class
// already used by Request Service validation.
// No new CSS is required.
// ========================================

function showTimeWindowConflictError() {

    if (!bookingTime) {
        return;
    }


    bookingTime.classList.add(
        "booking-field-error"
    );


    bookingTime.setAttribute(
        "aria-invalid",
        "true"
    );

}


function clearTimeWindowConflictError() {

    if (!bookingTime) {
        return;
    }


    if (
        !bookingTime.value &&
        document.getElementById("time-window-wrapper")?.classList.contains("booking-time-missing")
    ) {
        return;
    }


    bookingTime.classList.remove(
        "booking-field-error"
    );


    bookingTime.removeAttribute(
        "aria-invalid"
    );

}


// ========================================
// REFRESH TIME-WINDOW CAPACITY
// ========================================

async function refreshPreferredTimeWindowAvailability() {

    const serviceType =
        serviceTypeSelect?.value;


    // ========================================
    // CAPACITY ONLY APPLIES TO WALKING
    // AND DROP-IN SERVICES
    // ========================================

    if (
        serviceType !==
            "Dog Walking" &&
        serviceType !==
            "Drop-In Visit"
    ) {

        selectedDateCapacityConflicts.clear();

        clearTimeWindowConflictError();

        clearTimeWindowCapacityHelp();

        renderSelectedDates();

        return;

    }


    const requestedMinutes =
        getRequestedServiceMinutes();


    if (
        !requestedMinutes
    ) {

        selectedDateCapacityConflicts.clear();

        clearTimeWindowConflictError();

        clearTimeWindowCapacityHelp();

        renderSelectedDates();

        return;

    }


    const currentRequestId =
        ++preferredTimeAvailabilityRequestId;


    // ========================================
    // REMEMBER CURRENT DROPDOWN WINDOW
    // ========================================

    if (
        bookingTime?.value
    ) {

        lastSelectedTimeWindow =
            bookingTime.value;

    }


    // ========================================
    // NO SELECTED VISITS YET
    // ========================================

    if (
        selectedVisits.length === 0
    ) {

        selectedDateCapacityConflicts.clear();

        clearTimeWindowConflictError();

        clearTimeWindowCapacityHelp();

        renderSelectedDates();

        return;

    }


    // ========================================
    // CHECK EACH SAVED DATE + TIME VISIT
    // ========================================

    let availabilityChecks;


    try {

        availabilityChecks =
            await Promise.all(
                selectedVisits.map(
                    async visit => {

                        const {
                            data,
                            error
                        } =
                            await supabaseClient
                                .rpc(
                                    "get_service_window_availability",
                                    {

                                        p_visit_date:
                                            visit.date,

                                        p_time_window:
                                            visit.timeWindow,

                                        p_requested_minutes:
                                            requestedMinutes

                                    }
                                );


                        if (
                            error
                        ) {

                            console.error(
                                "Service window availability error:",
                                {
                                    date:
                                        visit.date,

                                    timeWindow:
                                        visit.timeWindow,

                                    error
                                }
                            );


                            throw error;

                        }


                        const availability =
                            Array.isArray(
                                data
                            )
                                ? data[0]
                                : data;


                        return {

                            date:
                                visit.date,

                            timeWindow:
                                visit.timeWindow,

                            available:
                                Boolean(
                                    availability
                                        ?.available
                                ),

                            capacityMinutes:
                                Number(
                                    availability
                                        ?.capacity_minutes ||
                                    0
                                ),

                            bookedMinutes:
                                Number(
                                    availability
                                        ?.booked_minutes ||
                                    0
                                ),

                            remainingMinutes:
                                Number(
                                    availability
                                        ?.remaining_minutes ||
                                    0
                                )

                        };

                    }
                )
            );

    }
    catch (
        error
    ) {

        console.error(
            "Preferred time availability refresh failed:",
            error
        );


        clearTimeWindowCapacityHelp();

        return;

    }


    // ========================================
    // IGNORE STALE AVAILABILITY RESPONSE
    // ========================================

    if (
        currentRequestId !==
        preferredTimeAvailabilityRequestId
    ) {

        return;

    }


    // ========================================
    // REBUILD EXACT VISIT CONFLICTS
    // ========================================

    selectedDateCapacityConflicts.clear();


    availabilityChecks.forEach(
        check => {

            if (
                !check.available
            ) {

                selectedDateCapacityConflicts.add(
                    getSelectedVisitCapacityKey(
                        check.date,
                        check.timeWindow
                    )
                );

            }

        }
    );


    // ========================================
    // SHOW CAPACITY MESSAGE IF NEEDED
    // ========================================

    if (
        selectedDateCapacityConflicts.size >
        0
    ) {

        showTimeWindowCapacityHelp();

    } else {

        clearTimeWindowCapacityHelp();

    }


    // ========================================
    // CURRENT DROPDOWN REMAINS AVAILABLE
    // FOR ADDING OTHER DATES
    // ========================================
    //
    // A saved Monday evening visit being full
    // must not disable that same evening window
    // for Tuesday, Wednesday, etc.
    //
    // Capacity is now evaluated per visit.
    // ========================================

    clearTimeWindowConflictError();


    renderSelectedDates();

}

// ========================================
// POPULATE PREFERRED TIME WINDOWS
// ========================================

async function populatePreferredTimeWindows() {


    const wrapper =
        document.getElementById(
            "time-window-wrapper"
        );


    const container =
        document.getElementById(
            "booking-time-windows"
        );


    if (
        !wrapper ||
        !container ||
        !bookingTime
    ) {

        return;

    }


    wrapper.style.display =
        "block";


    document.getElementById(
        "time-window-label"
    ).textContent =
        "Preferred Time Window";


    // ========================================
    // PRESERVE CURRENT TIME SELECTIONS
    // ========================================
    //
    // This is useful when the client changes
    // the service duration after already
    // choosing one or more visit times.
    //
    // If the primary time is blank, this is
    // treated as a fresh service selection.
    // ========================================

    const preservedTimeWindows =
        bookingTime.value
            ? getSelectedBookingTimeWindows()
            : [];


    // ========================================
    // RESET EXTRA TIME ROWS
    // ========================================

    container
        .querySelectorAll(
            ".booking-time-row-additional"
        )
        .forEach(
            row => {

                row.remove();

            }
        );


    // ========================================
    // POPULATE PRIMARY TIME SELECT
    // ========================================

    populateBookingTimeSelect(
        bookingTime,
        preservedTimeWindows[0] || ""
    );


    bookingTime.dataset.previousValue =
        bookingTime.value || "";


    // ========================================
    // RESTORE ADDITIONAL TIME SELECTS
    // ========================================

    preservedTimeWindows
        .slice(1)
        .forEach(
            timeWindow => {

                createAdditionalBookingTimeRow(
                    timeWindow
                );

            }
        );


    selectedDateCapacityConflicts.clear();


    lastSelectedTimeWindow =
        bookingTime.value || "";


    clearTimeWindowConflictError();

    clearTimeWindowCapacityHelp();


    syncBookingTimeWindowControls();


    renderSelectedDates();


    await refreshPreferredTimeWindowAvailability();

}


// ========================================
// POPULATE ONE BOOKING TIME SELECT
// ========================================

function populateBookingTimeSelect(
    select,
    selectedValue = ""
) {


    if (!select) {

        return;

    }


    select.innerHTML =
        `
            <option value="">
                Select a time window
            </option>
        `;


    const serviceType =
        serviceTypeSelect.value;


    const serviceOption =
        serviceOptionSelect.value;


    const pricing =
        getServicePrice(
            serviceType,
            serviceOption
        );


    TIME_WINDOWS.forEach(
        window => {


            const option =
                document.createElement(
                    "option"
                );


            option.value =
                window.value;


            const display =
                getPreferredTimeWindowLabel(
                    window,
                    pricing
                );


            option.textContent =
                display.label;


            option.dataset.surcharge =
                String(
                    display.surcharge
                );


            select.appendChild(
                option
            );

        }
    );


    if (
        selectedValue &&
        TIME_WINDOWS.some(
            window =>
                window.value ===
                selectedValue
        )
    ) {

        select.value =
            selectedValue;

    }

}


// ========================================
// GET ALL BOOKING TIME SELECTS
// ========================================

function getBookingTimeWindowSelects() {


    const container =
        document.getElementById(
            "booking-time-windows"
        );


    if (!container) {

        return [];

    }


    return Array.from(
        container.querySelectorAll(
            ".booking-time-select"
        )
    );

}


// ========================================
// GET SELECTED BOOKING TIME WINDOWS
// ========================================

function getSelectedBookingTimeWindows() {


    return [
        ...new Set(
            getBookingTimeWindowSelects()
                .map(
                    select =>
                        select.value
                )
                .filter(Boolean)
        )
    ];

}


// ========================================
// CREATE ADDITIONAL TIME ROW
// ========================================

function createAdditionalBookingTimeRow(
    selectedValue = ""
) {


    const container =
        document.getElementById(
            "booking-time-windows"
        );


    if (!container) {

        return null;

    }


    const row =
        document.createElement(
            "div"
        );


    row.className =
        "booking-time-row booking-time-row-additional";


    row.setAttribute(
        "data-booking-time-row",
        ""
    );


    const select =
        document.createElement(
            "select"
        );


    select.className =
        "booking-time-select booking-time-select-additional";


    populateBookingTimeSelect(
        select,
        selectedValue
    );


    select.dataset.previousValue =
        select.value || "";


    const removeButton =
        document.createElement(
            "button"
        );


    removeButton.type =
        "button";


    removeButton.className =
        "remove-booking-time-button";


    removeButton.setAttribute(
        "aria-label",
        "Remove visit time"
    );


    removeButton.textContent =
        "×";


    row.appendChild(
        select
    );


    row.appendChild(
        removeButton
    );


    container.appendChild(
        row
    );


    syncBookingTimeWindowControls();


    return select;

}


// ========================================
// REBUILD SELECTED DATE ARRAY
// ========================================

function rebuildSelectedDatesFromVisits() {


    selectedDates =
        [
            ...new Set(
                selectedVisits.map(
                    visit =>
                        visit.date
                )
            )
        ].sort();

}


// ========================================
// SORT SELECTED VISITS
// ========================================

function sortSelectedBookingVisits() {


    selectedVisits.sort(
        (
            firstVisit,
            secondVisit
        ) => {


            if (
                firstVisit.date !==
                secondVisit.date
            ) {

                return firstVisit.date.localeCompare(
                    secondVisit.date
                );

            }


                        const firstStart =
                getTimeWindowStartMinutes(
                    firstVisit.timeWindow
                );

            const secondStart =
                getTimeWindowStartMinutes(
                    secondVisit.timeWindow
                );

            if (
                firstStart !== secondStart
            ) {
                return firstStart - secondStart;
            }

            return String(firstVisit.timeWindow || "").localeCompare(
                String(secondVisit.timeWindow || "")
            );

        }
    );

}


// ========================================
// SYNC MULTI-TIME CONTROLS
// ========================================

function syncBookingTimeWindowControls() {


    const addButton =
        document.getElementById(
            "add-booking-time-button"
        );


    const help =
        document.getElementById(
            "booking-time-help"
        );


    const serviceType =
        serviceTypeSelect?.value;


    const supportsMultipleTimes =
        serviceType ===
            "Dog Walking" ||
        serviceType ===
            "Drop-In Visit";


    if (!supportsMultipleTimes) {


        if (addButton) {

            addButton.style.display =
                "none";

        }


        if (help) {

            help.style.display =
                "none";

        }


        return;

    }


    const selects =
        getBookingTimeWindowSelects();


    const selectedTimeWindows =
        getSelectedBookingTimeWindows();


    // ========================================
    // DISABLE DUPLICATE TIME WINDOWS
    // ========================================

    selects.forEach(
        select => {


            const ownValue =
                select.value;


            Array.from(
                select.options
            )
                .forEach(
                    option => {


                        if (!option.value) {

                            option.disabled =
                                false;

                            return;

                        }


                        option.disabled =
                            option.value !==
                                ownValue &&
                            selectedTimeWindows.includes(
                                option.value
                            );

                    }
                );

        }
    );


    // ========================================
    // ADD ANOTHER VISIT BUTTON
    // ========================================

    if (addButton) {


        addButton.style.display =
            "inline-flex";


        addButton.disabled =
            !bookingTime?.value ||
            selects.length >=
                TIME_WINDOWS.length;

    }


    // ========================================
    // MULTI-TIME HELPER TEXT
    // ========================================

    if (help) {


        help.style.display =
            selectedTimeWindows.length >
                1
                ? "block"
                : "none";

    }

}


// ========================================
// HANDLE TIME WINDOW CHANGE
// ========================================

async function handleBookingTimeWindowChange(
    select
) {


    if (!select) {

        return;

    }


    const previousValue =
        select.dataset.previousValue ||
        "";


    const nextValue =
        select.value ||
        "";


    // ========================================
    // PRIMARY TIME WAS CLEARED
    // ========================================

    if (
        select ===
            bookingTime &&
        !nextValue
    ) {


        selectedVisits =
            [];


        selectedDates =
            [];


        selectedDateCapacityConflicts.clear();


        lastSelectedTimeWindow =
            "";


        document
            .querySelectorAll(
                ".booking-time-row-additional"
            )
            .forEach(
                row => {

                    row.remove();

                }
            );


        select.dataset.previousValue =
            "";


        clearTimeWindowConflictError();

        clearTimeWindowCapacityHelp();


        syncBookingTimeWindowControls();

        renderSelectedDates();

        renderBookingCalendar();

        updateBookingTotal();


        return;

    }


    // ========================================
    // KEEP CURRENT DATES
    // ========================================
    //
    // If the client changes one of their visit
    // times AFTER selecting dates, the dates
    // remain selected and the new visit time is
    // applied to those same dates.
    // ========================================

    const datesToKeep =
        selectedDates.slice();


    // ========================================
    // REMOVE OLD TIME FROM SAVED VISITS
    // ========================================

    if (
        previousValue &&
        previousValue !==
            nextValue
    ) {


        selectedVisits =
            selectedVisits.filter(
                visit =>
                    visit.timeWindow !==
                    previousValue
            );

    }


    // ========================================
    // APPLY NEW TIME TO EXISTING DATES
    // ========================================

    if (nextValue) {


        datesToKeep.forEach(
            date => {


                const alreadyExists =
                    selectedVisits.some(
                        visit =>
                            visit.date ===
                                date &&
                            visit.timeWindow ===
                                nextValue
                    );


                if (!alreadyExists) {


                    selectedVisits.push({
                        date:
                            date,

                        timeWindow:
                            nextValue
                    });

                }

            }
        );

    }


    select.dataset.previousValue =
        nextValue;


    sortSelectedBookingVisits();

    rebuildSelectedDatesFromVisits();


    selectedDateCapacityConflicts.clear();


    lastSelectedTimeWindow =
        bookingTime?.value ||
        nextValue ||
        "";


    clearTimeWindowConflictError();

    clearTimeWindowCapacityHelp();


    syncBookingTimeWindowControls();

    renderSelectedDates();

    renderBookingCalendar();

    updateBookingTotal();


    await refreshPreferredTimeWindowAvailability();

}


// ========================================
// TIME WINDOW SELECT CHANGE
// ========================================

document
    .getElementById(
        "booking-time-windows"
    )
    ?.addEventListener(
        "change",
        event => {


            const select =
                event.target.closest(
                    ".booking-time-select"
                );


            if (!select) {

                return;

            }


            if (
                select === bookingTime &&
                select.value
            ) {
                clearBookingTimeFirstError();
            }


            handleBookingTimeWindowChange(
                select
            );

        }
    );


// ========================================
// ADD ANOTHER VISIT TIME
// ========================================

document
    .getElementById(
        "add-booking-time-button"
    )
    ?.addEventListener(
        "click",
        () => {


            if (
                !bookingTime?.value
            ) {


                showBookingTimeFirstError(
                    "add another time"
                );


                return;

            }


            const select =
                createAdditionalBookingTimeRow();


            syncBookingTimeWindowControls();


            select?.focus();

        }
    );


// ========================================
// REMOVE ADDITIONAL VISIT TIME
// ========================================

document
    .getElementById(
        "booking-time-windows"
    )
    ?.addEventListener(
        "click",
        event => {


            const removeButton =
                event.target.closest(
                    ".remove-booking-time-button"
                );


            if (!removeButton) {

                return;

            }


            const row =
                removeButton.closest(
                    ".booking-time-row-additional"
                );


            const select =
                row?.querySelector(
                    ".booking-time-select"
                );


            const removedTimeWindow =
                select?.value ||
                "";


            if (removedTimeWindow) {


                selectedVisits =
                    selectedVisits.filter(
                        visit =>
                            visit.timeWindow !==
                            removedTimeWindow
                    );


                selectedDateCapacityConflicts.clear();


                rebuildSelectedDatesFromVisits();

            }


            row?.remove();


            sortSelectedBookingVisits();


            syncBookingTimeWindowControls();

            renderSelectedDates();

            renderBookingCalendar();

            updateBookingTotal();


            refreshPreferredTimeWindowAvailability();

        }
    );

// ========================================
// REFRESH CAPACITY WHEN DATES CHANGE
// ========================================

document.addEventListener(
    "click",
    event => {

        const dateButton =
            event.target.closest(
                ".calendar-day"
            );


        const removeButton =
            event.target.closest(
                ".remove-date-button"
            );


        if (
            !dateButton &&
            !removeButton
        ) {
            return;
        }


        window.setTimeout(
            () => {

                if (
                    serviceTypeSelect?.value ===
                        "Dog Walking" ||
                    serviceTypeSelect?.value ===
                        "Drop-In Visit"
                ) {

                    refreshPreferredTimeWindowAvailability();

                }

            },
            0
        );

    }
);


// ========================================
// PET SITTING TIME BLOCKS
// ========================================

function populatePetSittingTimeBlocks() {

    const wrapper =
        document.getElementById(
            "time-window-wrapper"
        );


    const selectedPackage =
        serviceOptionSelect.value;


    bookingTime.innerHTML =
        `
            <option value="">
                Select a time block
            </option>
        `;


    selectedDateCapacityConflicts.clear();


    lastSelectedTimeWindow =
        "";


    clearTimeWindowConflictError();


    clearTimeWindowCapacityHelp();


    if (!selectedPackage) {

        wrapper.style.display =
            "none";


        renderSelectedDates();


        return;

    }


    const packageInfo =
        SERVICE_CONFIG[
            "Pet Sitting"
        ].options.find(
            option =>
                option.value ===
                selectedPackage
        );


    if (!packageInfo) {

        wrapper.style.display =
            "none";


        renderSelectedDates();


        return;

    }


    wrapper.style.display =
        "block";


    document.getElementById(
        "time-window-label"
    ).textContent =
        "Time Block";


    packageInfo.timeBlocks.forEach(
        block => {

            const option =
                document.createElement(
                    "option"
                );


            option.value =
                block;


            option.textContent =
                block;


            bookingTime.appendChild(
                option
            );

        }
    );


    renderSelectedDates();

}


// ========================================
// BOOKING CALENDAR
// ========================================

document
    .getElementById(
        "calendar-prev"
    )
    ?.addEventListener(
        "click",
        () => {

            calendarMonth--;


            if (
                calendarMonth < 0
            ) {

                calendarMonth =
                    11;

                calendarYear--;

            }


            renderBookingCalendar();

        }
    );


document
    .getElementById(
        "calendar-next"
    )
    ?.addEventListener(
        "click",
        () => {

            calendarMonth++;


            if (
                calendarMonth > 11
            ) {

                calendarMonth =
                    0;

                calendarYear++;

            }


            renderBookingCalendar();

        }
    );


function renderBookingCalendar() {

    const grid =
        document.getElementById(
            "booking-calendar-grid"
        );


    const label =
        document.getElementById(
            "calendar-month-label"
        );


    if (
        !grid ||
        !label
    ) {
        return;
    }


    label.textContent =
        new Date(
            calendarYear,
            calendarMonth,
            1
        )
            .toLocaleDateString(
                "en-US",
                {
                    month: "long",
                    year: "numeric"
                }
            );


    grid.innerHTML =
        "";


    const firstDay =
        new Date(
            calendarYear,
            calendarMonth,
            1
        );


    let blanks =
        firstDay.getDay();


    if (
        blanks < 0
    ) {

        blanks =
            6;

    }


    for (
        let i = 0;
        i < blanks;
        i++
    ) {

        const blank =
            document.createElement(
                "div"
            );


        blank.className =
            "calendar-empty-day";


        grid.appendChild(
            blank
        );

    }


    const days =
        new Date(
            calendarYear,
            calendarMonth + 1,
            0
        ).getDate();


    const today =
        getLocalDateString();


    for (
        let day = 1;
        day <= days;
        day++
    ) {

        const date =
            makeDateString(
                calendarYear,
                calendarMonth,
                day
            );


        const holidayName =
            getServiceHolidayName(
                date
            );


        const button =
            document.createElement(
                "button"
            );


        button.type =
            "button";


        button.className =
            "calendar-day";


        // ========================================
        // DAY NUMBER
        // ========================================

        const dayNumber =
            document.createElement(
                "span"
            );


        dayNumber.className =
            "calendar-day-number";


        dayNumber.textContent =
            day;


        button.appendChild(
            dayNumber
        );


        // ========================================
        // HOLIDAY INDICATOR
        // ========================================
        
        if (
            holidayName
        ) {
        
            button.classList.add(
                "calendar-day-holiday"
            );
        
        
            const holidayStar =
                document.createElement(
                    "span"
                );
        
        
            holidayStar.className =
                "calendar-holiday-star";
        
        
            holidayStar.textContent =
                "✦";
        
        
            holidayStar.setAttribute(
                "aria-hidden",
                "true"
            );
        
        
            button.appendChild(
                holidayStar
            );
        
        
            button.title =
                `${holidayName} — holiday pricing applies`;
        
        
            button.setAttribute(
                "aria-label",
                `${day}, ${holidayName}. Holiday pricing applies.`
            );
        
        } else {
        
            button.setAttribute(
                "aria-label",
                String(day)
            );
        
        }
        
        
        // ========================================
        // PAST DATE / EXPIRED TIME WINDOW
        // ========================================

        const selectedWindows =
            getSelectedBookingTimeWindows();

        const dateUnavailable =
            hasBookingWindowEnded(date, "") ||
            selectedWindows.some(timeWindow =>
                hasBookingWindowEnded(date, timeWindow)
            );

        if (dateUnavailable) {
            button.disabled = true;

            button.classList.add(
                "calendar-day-past"
            );

            button.title =
                "This date or a selected time window has already passed.";

            button.setAttribute(
                "aria-label",
                `${day}. Unavailable: the date or selected time window has passed.`
            );
        }

        
        // ========================================
        // TODAY
        // ========================================
        
        if (
            date === today
        ) {
        
            button.classList.add(
                "calendar-day-today"
            );
        
        }
        
        
        // ========================================
        // SELECTED DATE
        // ========================================
        
        const hasSelectedVisit =
            selectedVisits.some(
                visit =>
                    visit.date ===
                    date
            );
        
        
        if (
            hasSelectedVisit
        ) {
        
            button.classList.add(
                "calendar-day-selected"
            );
        
        }
        
        
        // ========================================
        // CALENDAR DAY CLICK
        // ========================================

        button.addEventListener(
            "click",
            () => {
                const selectedWindows =
                    getSelectedBookingTimeWindows();

                const expired =
                    hasBookingWindowEnded(date, "") ||
                    selectedWindows.some(timeWindow =>
                        hasBookingWindowEnded(date, timeWindow)
                    );

                if (expired) {
                    renderBookingCalendar();
                    return;
                }

                toggleSelectedDate(date);
            }
        );

        
        grid.appendChild(
            button
        );
        
        }

        
        }
        
  
// ========================================
// TOGGLE SELECTED DATE
// ========================================

function toggleSelectedDate(
    date
) {


    const selectedTimeWindows =
        getSelectedBookingTimeWindows();


    // ========================================
    // REQUIRE AT LEAST ONE TIME WINDOW
    // ========================================

    if (
        selectedTimeWindows.length ===
        0
    ) {


        showBookingTimeFirstError(
            "tap your dates"
        );


        return;

    }


    // ========================================
    // CHECK WHETHER THIS DATE ALREADY HAS
    // EVERY CURRENTLY SELECTED VISIT TIME
    // ========================================
    //
    // Example:
    //
    // Selected times:
    // 10 AM - 12 PM
    // 4 PM - 6 PM
    //
    // If Monday already has BOTH visits,
    // tapping Monday removes both.
    //
    // If Monday has neither, or only one,
    // tapping Monday fills in every missing
    // visit time.
    // ========================================

    const dateHasEveryTimeWindow =
        selectedTimeWindows.every(
            timeWindow =>
                selectedVisits.some(
                    visit =>
                        visit.date ===
                            date &&
                        visit.timeWindow ===
                            timeWindow
                )
        );


    // ========================================
    // REMOVE ENTIRE DATE
    // ========================================

    if (
        dateHasEveryTimeWindow
    ) {


        selectedTimeWindows.forEach(
            timeWindow => {


                selectedDateCapacityConflicts.delete(
                    getSelectedVisitCapacityKey(
                        date,
                        timeWindow
                    )
                );

            }
        );


        selectedVisits =
            selectedVisits.filter(
                visit =>
                    !(
                        visit.date ===
                            date &&
                        selectedTimeWindows.includes(
                            visit.timeWindow
                        )
                    )
            );

    } else {


        // ========================================
        // ADD ALL MISSING VISITS FOR THIS DATE
        // ========================================

        selectedTimeWindows.forEach(
            timeWindow => {


                const alreadyExists =
                    selectedVisits.some(
                        visit =>
                            visit.date ===
                                date &&
                            visit.timeWindow ===
                                timeWindow
                    );


                if (
                    alreadyExists
                ) {

                    return;

                }


                selectedVisits.push({
                    date:
                        date,

                    timeWindow:
                        timeWindow
                });

            }
        );

    }


    // ========================================
    // SORT VISITS
    // ========================================

    sortSelectedBookingVisits();


    // ========================================
    // REBUILD UNIQUE SERVICE DATES
    // ========================================

    rebuildSelectedDatesFromVisits();


    // ========================================
    // REDRAW BOOKING UI
    // ========================================

    renderSelectedDates();

    renderBookingCalendar();

}


// ========================================
// SELECTED VISITS
// ========================================

let bookingExpandedDateGroups =
    new Set();


function renderSelectedDates() {


    const list =
        document.getElementById(
            "selected-dates-list"
        );


    const count =
        document.getElementById(
            "selected-date-count"
        );


    if (
        !list ||
        !count
    ) {

        return;

    }


    // ========================================
    // TOTAL VISIT COUNT
    // ========================================

    count.textContent =
        `${selectedVisits.length} ${
            selectedVisits.length === 1
                ? "visit"
                : "visits"
        }`;


    // ========================================
    // EMPTY STATE
    // ========================================

    if (
        selectedVisits.length ===
        0
    ) {


        bookingExpandedDateGroups.clear();


        list.innerHTML =
            `
                <p class="empty-dates-message">
                    No visits selected yet.
                </p>
            `;


        updateBookingTotal();


        return;

    }


    // ========================================
    // GROUP VISITS BY DATE
    // ========================================

    const visitsByDate =
        new Map();


    selectedVisits.forEach(
        (
            visit,
            index
        ) => {


            if (
                !visitsByDate.has(
                    visit.date
                )
            ) {

                visitsByDate.set(
                    visit.date,
                    []
                );

            }


            visitsByDate
                .get(
                    visit.date
                )
                .push({
                    visit,
                    index
                });

        }
    );


    // ========================================
    // REMOVE OLD EXPANDED DATE REFERENCES
    // ========================================

    const activeDates =
        new Set(
            visitsByDate.keys()
        );


    Array.from(
        bookingExpandedDateGroups
    )
        .forEach(
            date => {


                if (
                    !activeDates.has(
                        date
                    )
                ) {

                    bookingExpandedDateGroups.delete(
                        date
                    );

                }

            }
        );


    // ========================================
    // OPEN FIRST DATE BY DEFAULT
    // ========================================

    if (
        bookingExpandedDateGroups.size ===
        0
    ) {


        const firstDate =
            visitsByDate
                .keys()
                .next()
                .value;


        if (firstDate) {

            bookingExpandedDateGroups.add(
                firstDate
            );

        }

    }


    // ========================================
    // RENDER DATE GROUPS
    // ========================================
    
    const selectedPetIds =
        [
            Number(
                bookingPetSelect?.value
            ),
            ...getSelectedAdditionalPetIds()
        ]
            .filter(
                petId =>
                    Number.isFinite(
                        petId
                    ) &&
                    petId >
                    0
            );
    
    
    const selectedPetNames =
        selectedPetIds
            .map(
                petId =>
                    currentPets.find(
                        pet =>
                            Number(
                                pet.id
                            ) ===
                            petId
                    )?.name
            )
            .filter(
                Boolean
            );
    
    
    const selectedPetChipsHtml =
        selectedPetNames.length
            ? selectedPetNames
                .map(
                    petName => `
                        <span class="selected-visit-pet-chip">
                            ${escapeHtml(
                                petName
                            )}
                        </span>
                    `
                )
                .join("")
            : `
                <span class="selected-visit-pet-chip selected-visit-pet-chip-missing">
                    Selected Pet
                </span>
            `;
    
    
    const selectedServiceType =
        serviceTypeSelect?.value ||
        "Service";
    
    
    const selectedServiceOption =
        serviceOptionSelect?.value ||
        "";
    
    
    list.innerHTML =
        Array.from(
            visitsByDate.entries()
        )
            .map(
                (
                    [
                        date,
                        visits
                    ]
                ) => {
    
    
                    const isExpanded =
                        bookingExpandedDateGroups.has(
                            date
                        );
    
    
                    const hasGroupConflict =
                        visits.some(
                            item =>
                                hasSelectedVisitCapacityConflict(
                                    item.visit.date,
                                    item.visit.timeWindow
                                )
                        );
    
    
                    return `
                        <section
                            class="
                                selected-date-group
                                ${
                                    hasGroupConflict
                                        ? "selected-date-group-conflict"
                                        : ""
                                }
                            "
                        >
    
    
                            <button
                                type="button"
                                class="selected-date-group-header"
                                aria-expanded="${
                                    isExpanded
                                        ? "true"
                                        : "false"
                                }"
                            >
    
                                <span class="selected-date-group-header-copy">
    
                                    <strong class="selected-date-group-title">
                                        ${formatDate(
                                            date
                                        )}
                                    </strong>
    
                                    <span class="selected-date-group-meta">
                                        ${visits.length} ${
                                            visits.length ===
                                            1
                                                ? "visit"
                                                : "visits"
                                        }
                                    </span>
    
                                </span>
    
    
                                <span
                                    class="
                                        selected-date-group-arrow
                                        ${
                                            isExpanded
                                                ? "selected-date-group-arrow-open"
                                                : ""
                                        }
                                    "
                                    aria-hidden="true"
                                >
                                    ▼
                                </span>
    
                            </button>
    
    
                            <div
                                class="selected-date-group-content"
                                ${
                                    isExpanded
                                        ? ""
                                        : "hidden"
                                }
                            >
    
                                ${
                                    visits
                                        .map(
                                            item => {
    
    
                                                const visit =
                                                    item.visit;
    
    
                                                const hasConflict =
                                                    hasSelectedVisitCapacityConflict(
                                                        visit.date,
                                                        visit.timeWindow
                                                    );
    
    
                                                return `
                                                    <div
                                                        class="
                                                            selected-date-item
                                                            selected-date-group-visit
                                                            ${
                                                                hasConflict
                                                                    ? "selected-date-item-conflict"
                                                                    : ""
                                                            }
                                                        "
                                                    >
    
    
                                                        <div class="selected-visit-summary">
    
    
                                                            <div class="selected-visit-pet-chips">
                                                                ${selectedPetChipsHtml}
                                                            </div>
    
    
                                                            <div class="selected-visit-service-line">
    
                                                                <strong class="selected-visit-service-name">
                                                                    ${escapeHtml(
                                                                        selectedServiceType
                                                                    )}
                                                                </strong>
    
                                                                ${
                                                                    selectedServiceOption
                                                                        ? `
                                                                            <span class="selected-visit-service-separator">
                                                                                ·
                                                                            </span>
    
                                                                            <span class="selected-visit-service-option">
                                                                                ${escapeHtml(
                                                                                    selectedServiceOption
                                                                                )}
                                                                            </span>
                                                                        `
                                                                        : ""
                                                                }
    
                                                            </div>
    
    
                                                            <div class="selected-visit-time-row">
    
                                                                <span
                                                                    class="
                                                                        selected-visit-time
                                                                        ${
                                                                            hasConflict
                                                                                ? "selected-visit-time-conflict"
                                                                                : ""
                                                                        }
                                                                    "
                                                                >
                                                                    ${escapeHtml(
                                                                        visit.timeWindow
                                                                    )}
                                                                </span>
    
    
                                                                ${
                                                                    hasConflict
                                                                        ? `
                                                                            <span class="selected-visit-unavailable">
                                                                                Unavailable
                                                                            </span>
                                                                        `
                                                                        : ""
                                                                }
    
                                                            </div>
    
    
                                                        </div>
    
    
                                                        <button
                                                            type="button"
                                                            class="remove-date-button"
                                                            data-visit-index="${item.index}"
                                                        >
                                                            Remove
                                                        </button>
    
    
                                                    </div>
                                                `;
    
                                            }
                                        )
                                        .join("")
                                }
    
                            </div>
    
                        </section>
                    `;
    
                }
            )
            .join("");

    // ========================================
    // DATE GROUP TOGGLE
    // ========================================

    list
        .querySelectorAll(
            ".selected-date-group-header"
        )
        .forEach(
            button => {


                button.addEventListener(
                    "click",
                    () => {


                        const group =
                            button.closest(
                                ".selected-date-group"
                            );


                        const content =
                            group?.querySelector(
                                ".selected-date-group-content"
                            );


                        const arrow =
                            group?.querySelector(
                                ".selected-date-group-arrow"
                            );


                        const title =
                            group?.querySelector(
                                ".selected-date-group-title"
                            );


                        if (
                            !group ||
                            !content ||
                            !title
                        ) {

                            return;

                        }


                        const dateText =
                            title.textContent;


                        const date =
                            Array.from(
                                visitsByDate.keys()
                            )
                                .find(
                                    dateKey =>
                                        formatDate(
                                            dateKey
                                        ) ===
                                        dateText
                                            .trim()
                                );


                        if (!date) {

                            return;

                        }


                        const isExpanded =
                            button.getAttribute(
                                "aria-expanded"
                            ) ===
                            "true";


                        if (isExpanded) {


                            bookingExpandedDateGroups.delete(
                                date
                            );


                            button.setAttribute(
                                "aria-expanded",
                                "false"
                            );


                            content.hidden =
                                true;


                            arrow?.classList.remove(
                                "selected-date-group-arrow-open"
                            );


                        } else {


                            bookingExpandedDateGroups.add(
                                date
                            );


                            button.setAttribute(
                                "aria-expanded",
                                "true"
                            );


                            content.hidden =
                                false;


                            arrow?.classList.add(
                                "selected-date-group-arrow-open"
                            );

                        }

                    }
                );

            }
        );


    // ========================================
    // REMOVE INDIVIDUAL VISIT
    // ========================================

    list
        .querySelectorAll(
            ".remove-date-button"
        )
        .forEach(
            button => {


                button.addEventListener(
                    "click",
                    () => {


                        const visitIndex =
                            Number(
                                button.dataset.visitIndex
                            );


                        const removedVisit =
                            selectedVisits[
                                visitIndex
                            ];


                        if (
                            !removedVisit
                        ) {

                            return;

                        }


                        selectedVisits.splice(
                            visitIndex,
                            1
                        );


                        selectedDateCapacityConflicts.delete(
                            getSelectedVisitCapacityKey(
                                removedVisit.date,
                                removedVisit.timeWindow
                            )
                        );


                        rebuildSelectedDatesFromVisits();


                        const dateStillExists =
                            selectedVisits.some(
                                visit =>
                                    visit.date ===
                                    removedVisit.date
                            );


                        if (
                            !dateStillExists
                        ) {

                            bookingExpandedDateGroups.delete(
                                removedVisit.date
                            );

                        }


                        renderSelectedDates();

                        renderBookingCalendar();

                    }
                );

            }
        );


    updateBookingTotal();

}

// ========================================
// BOARDING
// ========================================

const boardingDropoff =
    document.getElementById(
        "boarding-dropoff"
    );


const boardingPickup =
    document.getElementById(
        "boarding-pickup"
    );


const boardingPickupWindow =
    document.getElementById(
        "boarding-pickup-window"
    );


boardingDropoff
    ?.addEventListener(
        "change",
        () => {

            if (
                boardingDropoff.value
            ) {

                boardingPickup.min =
                    addDaysToDateString(
                        boardingDropoff.value,
                        1
                    );

            }


            updateBookingTotal();

        }
    );


boardingPickup
    ?.addEventListener(
        "change",
        updateBookingTotal
    );


boardingPickupWindow
    ?.addEventListener(
        "change",
        updateBookingTotal
    );


function resetBoardingDates() {

    const today =
        getLocalDateString();


    boardingDropoff.min =
        today;


    boardingPickup.min =
        addDaysToDateString(
            today,
            1
        );


    boardingDropoff.value =
        "";


    boardingPickup.value =
        "";


    boardingPickupWindow.value =
        "";

}


function getBoardingNightCount() {

    if (
        !boardingDropoff?.value ||
        !boardingPickup?.value
    ) {

        return 0;

    }


    const difference =
        parseLocalDate(
            boardingPickup.value
        ) -
        parseLocalDate(
            boardingDropoff.value
        );


    return Math.max(
        0,
        Math.round(
            difference /
            86400000
        )
    );

}


function getBoardingPickupFee() {

    if (
        !boardingPickupWindow?.value
    ) {

        return 0;

    }


    return Number(
        boardingPickupWindow.options[
            boardingPickupWindow.selectedIndex
        ].dataset.fee
    ) || 0;

}

// ========================================
// BOOKING PRICE
// ========================================

function updateBookingTotal() {

    const serviceType =
        serviceTypeSelect?.value;


    const priceDisplay =
        document.getElementById(
            "booking-price"
        );


    const countDisplay =
        document.getElementById(
            "booking-count"
        );


    const details =
        document.getElementById(
            "booking-price-details"
        );


    if (!serviceType) {

        countDisplay.textContent =
            "0 services";


        priceDisplay.textContent =
            "$0.00";


        details.textContent =
            "";


        return;

    }


    const petCount =
        getSelectedPetCount();


    const additionalPetCount =
        Math.max(
            petCount - 1,
            0
        );


    // ========================================
    // DOG BOARDING
    // ========================================

    if (
        serviceType ===
        "Dog Boarding"
    ) {

        const pricing =
            getServicePrice(
                "Dog Boarding"
            );


        const nightlyBasePrice =
            Number(
                pricing?.base_price
            ) || 0;


        const holidayFee =
            Number(
                pricing?.holiday_fee
            ) || 0;


        const nights =
            getBoardingNightCount();


        const nightlyTotal =
            nightlyBasePrice *
            Math.max(
                petCount,
                1
            );


        const pickupFee =
            getBoardingPickupFee();


        const boardingNightDates =
            (
                boardingDropoff?.value &&
                boardingPickup?.value
            )
                ? getBoardingNightDates(
                    boardingDropoff.value,
                    boardingPickup.value
                )
                : [];


        const holidayNights =
            boardingNightDates
                .map(
                    date => ({
                        date,
                        holidayName:
                            getServiceHolidayName(
                                date
                            )
                    })
                )
                .filter(
                    item =>
                        Boolean(
                            item.holidayName
                        )
                );


        const holidayTotal =
            holidayNights.length *
            holidayFee;


        const total =
            (
                nights *
                nightlyTotal
            ) +
            holidayTotal +
            pickupFee;


        countDisplay.textContent =
            `${nights} ${
                nights === 1
                    ? "night"
                    : "nights"
            }`;


        priceDisplay.textContent =
            `$${total.toFixed(2)}`;


        const pieces =
            [];


        if (
            nights > 0 &&
            petCount > 0 &&
            nightlyBasePrice > 0
        ) {

            pieces.push(
                `${petCount} ${
                    petCount === 1
                        ? "pet"
                        : "pets"
                } × $${formatServicePrice(
                    nightlyBasePrice
                )} × ${nights} ${
                    nights === 1
                        ? "night"
                        : "nights"
                }`
            );

        }


        if (
            holidayNights.length === 1 &&
            holidayFee > 0
        ) {

            pieces.push(
                `${holidayNights[0].holidayName} +$${formatServicePrice(
                    holidayFee
                )}`
            );

        } else if (
            holidayNights.length > 1 &&
            holidayFee > 0
        ) {

            pieces.push(
                `${holidayNights.length} holiday nights × $${formatServicePrice(
                    holidayFee
                )}`
            );

        }


        if (
            pickupFee > 0
        ) {

            pieces.push(
                "$50.00 extended pickup"
            );

        }


        details.textContent =
            pieces.join(" + ");


        return;

    }


    // ========================================
    // NON-BOARDING SERVICES
    // ========================================

    const selectedOption =
        serviceOptionSelect.options[
            serviceOptionSelect.selectedIndex
        ];


    const basePrice =
        Number(
            selectedOption
                ?.dataset.price
        ) || 0;


    const pricing =
        getServicePrice(
            serviceType,
            serviceOptionSelect.value
        );


    const holidayFee =
        Number(
            pricing?.holiday_fee
        ) || 0;


    const perAdditionalPetFee =
        Number(
            pricing?.additional_pet_fee
        ) || 0;


    let additionalPetFee =
        0;


    if (
        serviceType ===
            "Dog Walking" ||
        serviceType ===
            "Drop-In Visit"
    ) {

        additionalPetFee =
            additionalPetCount *
            perAdditionalPetFee;

    }


// ========================================
// CALCULATE WEEKLY SERVICE DAYS
// ========================================
//
// 5+ UNIQUE service days within any 7 days in a row
// (e.g. Mon-Fri or Thu-Mon) receives the client’s weekly discount.
//
// Multiple visits on the same date still
// count as ONE service day.
//
// Dog Walking, Drop-In and Pet Sitting qualify.
// ========================================

const weeklyServiceDays =
    new Map();


selectedVisits.forEach(
    visit => {

        const weekKey =
            getWeekKey(
                visit.date
            );


        if (
            !weeklyServiceDays.has(
                weekKey
            )
        ) {

            weeklyServiceDays.set(
                weekKey,
                new Set()
            );

        }


        weeklyServiceDays
            .get(
                weekKey
            )
            .add(
                visit.date
            );

    }
);



const configuredWeeklyDiscountPercent = Number(currentProfile?.legacy_discount_percent);
const weeklyDiscountPercent = currentProfile?.legacy_discount_active === true
    && Number.isFinite(configuredWeeklyDiscountPercent)
    && configuredWeeklyDiscountPercent >= 0
    && configuredWeeklyDiscountPercent <= 100
        ? configuredWeeklyDiscountPercent
        : 12;
const weeklyDiscountRate = weeklyDiscountPercent / 100;

    // ========================================
    // CALCULATE EACH SELECTED VISIT
    // ========================================
    
    const pricedVisits =
        selectedVisits.map(
            visit => {
    
                let surcharge =
                    0;
    
    
                if (
                    serviceType ===
                        "Dog Walking" ||
                    serviceType ===
                        "Drop-In Visit"
                ) {
    
                    const timeWindowConfig =
                        TIME_WINDOWS.find(
                            window =>
                                window.value ===
                                visit.timeWindow
                        );
    
    
                    if (
                        timeWindowConfig
                    ) {
    
                        const timeWindowDisplay =
                            getPreferredTimeWindowLabel(
                                timeWindowConfig,
                                pricing
                            );
    
    
                        surcharge =
                            Number(
                                timeWindowDisplay
                                    ?.surcharge
                            ) || 0;
    
                    }
    
                }
    
    
                const holidayName =
                    getServiceHolidayName(
                        visit.date
                    );
    
    
                const visitHolidayFee =
                    holidayName
                        ? holidayFee
                        : 0;
    
    
                // ========================================
                // 5+ DAY WEEKLY DISCOUNT
                // ========================================
    
                // 5+ different days within any 7 days in a row
                // around this visit (matches the database).
                const weekServiceDayCount =
                    getRollingServiceDayCount(
                        visit.date,
                        selectedVisits.map(item => item.date)
                    );
    
    
                const qualifiesForWeeklyDiscount =
                    (
                        serviceType ===
                            "Dog Walking" ||
                        serviceType ===
                            "Drop-In Visit" ||
                        serviceType ===
                            "Pet Sitting"
                    ) &&
                    weekServiceDayCount >=
                        5;
    
    
                const discountableBase =
                    basePrice +
                    additionalPetFee;
    
    
                const weeklyDiscount =
                    qualifiesForWeeklyDiscount
                        ? Math.round(
                            (
                                discountableBase *
                                weeklyDiscountRate
                            ) *
                            100
                        ) / 100
                        : 0;
    
    
                const visitTotal =
                    discountableBase -
                    weeklyDiscount +
                    surcharge +
                    visitHolidayFee;
    
    
                return {
    
                    ...visit,
    
                    surcharge,
    
                    holidayName,
    
                    holidayFee:
                        visitHolidayFee,
    
                    weeklyDiscount,
    
                    qualifiesForWeeklyDiscount,
    
                    total:
                        visitTotal
    
                };
    
            }
        );
    
    // ========================================
    // TOTAL PRICE
    // ========================================

    const total =
        pricedVisits.reduce(
            (
                sum,
                visit
            ) =>
                sum +
                visit.total,
            0
        );


    countDisplay.textContent =
        `${selectedVisits.length} ${
            selectedVisits.length === 1
                ? "service"
                : "services"
        }`;


    priceDisplay.textContent =
        `$${total.toFixed(2)}`;


    const pieces =
        [];


    // ========================================
    // BASE SERVICE PRICE
    // ========================================

    if (
        selectedVisits.length &&
        basePrice
    ) {

        pieces.push(
            `${selectedVisits.length} × $${formatServicePrice(
                basePrice
            )}`
        );

    }


    // ========================================
    // ADDITIONAL PET PRICE
    // ========================================

    if (
        selectedVisits.length &&
        additionalPetFee > 0
    ) {

        pieces.push(
            `${additionalPetCount} additional ${
                additionalPetCount === 1
                    ? "pet"
                    : "pets"
            } × $${formatServicePrice(
                perAdditionalPetFee
            )} per visit`
        );

    }


    // ========================================
    // PET SITTING INCLUDED PETS
    // ========================================

    if (
        selectedVisits.length &&
        serviceType ===
            "Pet Sitting" &&
        additionalPetCount > 0
    ) {

        pieces.push(
            `${additionalPetCount} additional ${
                additionalPetCount === 1
                    ? "pet"
                    : "pets"
            } included`
        );

    }


    // ========================================
    // WEEKLY DISCOUNT
    // ========================================
    
    const weeklyDiscountTotal =
        pricedVisits.reduce(
            (
                sum,
                visit
            ) =>
                sum +
                Number(
                    visit.weeklyDiscount ||
                    0
                ),
            0
        );
    
    
    const discountedVisitCount =
        pricedVisits.filter(
            visit =>
                visit.weeklyDiscount >
                0
        ).length;
    
    
    if (
        weeklyDiscountTotal >
        0
    ) {
    
        pieces.push(
            `${weeklyDiscountPercent}% weekly discount -$${formatServicePrice(
                weeklyDiscountTotal
            )}`
        );
    
    }
    
    // ========================================
    // EVENING SURCHARGES
    // ========================================

    const eveningSurchargeTotal =
        pricedVisits.reduce(
            (
                sum,
                visit
            ) =>
                sum +
                visit.surcharge,
            0
        );


    const eveningSurchargeVisitCount =
        pricedVisits.filter(
            visit =>
                visit.surcharge > 0
        ).length;


    if (
        eveningSurchargeTotal > 0
    ) {

        if (
            eveningSurchargeVisitCount === 1
        ) {

            pieces.push(
                `Evening fee +$${formatServicePrice(
                    eveningSurchargeTotal
                )}`
            );

        } else {

            pieces.push(
                `${eveningSurchargeVisitCount} evening fees +$${formatServicePrice(
                    eveningSurchargeTotal
                )}`
            );

        }

    }


    // ========================================
    // HOLIDAY PRICE BREAKDOWN
    // ========================================

    const holidayVisits =
        pricedVisits.filter(
            visit =>
                visit.holidayName &&
                visit.holidayFee > 0
        );


    const holidayTotal =
        holidayVisits.reduce(
            (
                sum,
                visit
            ) =>
                sum +
                visit.holidayFee,
            0
        );


    if (
        holidayVisits.length === 1
    ) {

        pieces.push(
            `${holidayVisits[0].holidayName} +$${formatServicePrice(
                holidayTotal
            )}`
        );

    } else if (
        holidayVisits.length > 1
    ) {

        pieces.push(
            `${holidayVisits.length} holiday services +$${formatServicePrice(
                holidayTotal
            )}`
        );

    }


    details.textContent =
        pieces.join(" + ");

}

// ========================================
// CHECK WHETHER A BOOKING WINDOW HAS ENDED
// ========================================

function hasBookingWindowEnded(
    date,
    timeWindow
) {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
            timeZone: "America/Chicago",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
        })
            .formatToParts(new Date())
            .map(part => [part.type, part.value])
    );

    const today =
        `${parts.year}-${parts.month}-${parts.day}`;

    if (date !== today) {
        return date < today;
    }

    const times = [
        ...String(timeWindow || "").matchAll(
            /(\d{1,2}):(\d{2})\s*(AM|PM)/gi
        )
    ];

    if (!times.length) {
        return false;
    }

    const end = times[times.length - 1];

    const endMinutes =
        (
            Number(end[1]) % 12 +
            (end[3].toUpperCase() === "PM" ? 12 : 0)
        ) * 60 +
        Number(end[2]);

    const currentMinutes =
        Number(parts.hour) * 60 +
        Number(parts.minute);

    // Overnight slots are booked on the evening date and close at start time.
    const start = times[0];
    const startMinutes =
        (Number(start[1]) % 12 +
            (start[3].toUpperCase() === "PM" ? 12 : 0)) * 60 +
        Number(start[2]);

    if (times.length > 1 && endMinutes < startMinutes) {
        return currentMinutes >= startMinutes;
    }

    return currentMinutes >= endMinutes;
}

// ========================================
// ROLLING SERVICE DAY COUNT
// ========================================

function getRollingServiceDayCount(
    dateString,
    serviceDates
) {
    const uniqueDates =
        [...new Set(serviceDates)];

    let best = 0;

    for (let offset = -6; offset <= 0; offset++) {
        const start =
            addDaysToDateString(dateString, offset);

        const end =
            addDaysToDateString(start, 6);

        const count =
            uniqueDates.filter(date =>
                date >= start &&
                date <= end
            ).length;

        best = Math.max(best, count);
    }

    return best;
}

// ========================================
// WEEK VALIDATION
// ========================================

function getWeekKey(
    dateString
) {
    const date = parseLocalDate(dateString);

    const day = date.getDay();

    const difference =
        day === 0
            ? -6
            : 1 - day;

    date.setDate(
        date.getDate() + difference
    );

    return makeDateString(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    );
}

async function validateThreePerWeek(
    serviceType
) {
    if (selectedDates.length === 0) {
        return {
            valid: false,
            message: "Please select at least one service date."
        };
    }

    if (!currentUser?.id) {
        return {
            valid: false,
            message: "Please sign in again before booking."
        };
    }

    // ========================================
    // CHECK CLIENT BOOKING MINIMUM
    // ========================================

    try {
        const { data, error } = await supabaseClient
            .from("client_booking_rules")
            .select("waive_minimum")
            .eq("client_id", currentUser.id)
            .maybeSingle();

        if (error) throw error;

        if (data?.waive_minimum === true) {
            return {
                valid: true
            };
        }
    } catch (error) {
        console.error(
            "Booking minimum could not be checked:",
            error
        );

        return {
            valid: false,
            message:
                "We couldn't verify your booking settings. Please try again."
        };
    }

    // ========================================
    // ROLLING 7-DAY RULE
    // ========================================
    //
    // Every selected date needs at least 3 unique
    // service dates inside a 7-day stretch that
    // includes it.
    //
    // Existing bookings and selected dates count.
    // Multiple visits on one date count as one day.
    // ========================================

    const newDates =
        Array.from(new Set(selectedDates)).sort();

    const rangeStart =
        addDaysToDateString(newDates[0], -6);

    const rangeEnd =
        addDaysToDateString(
            newDates[newDates.length - 1],
            6
        );

    const {
        data: existingVisits,
        error
    } = await supabaseClient
        .from("visits")
        .select("id, visit_date, service_type, status")
        .eq("client_id", currentUser.id)
        .eq("service_type", serviceType)
        .gte("visit_date", rangeStart)
        .lte("visit_date", rangeEnd);

    if (error) {
        console.error(
            "Weekly booking validation error:",
            error
        );

        return {
            valid: false,
            message:
                "We couldn't verify your existing bookings. Please try again."
        };
    }

    // ========================================
    // COMBINE EXISTING AND SELECTED DATES
    // ========================================

    const existingDates = new Set(
        (existingVisits || [])
            .filter(visit =>
                String(visit.status || "")
                    .trim()
                    .toLowerCase() !== "cancelled"
            )
            .map(visit => visit.visit_date)
    );

    const allDates = new Set([
        ...existingDates,
        ...newDates
    ]);

    const countInStretch = startDate => {
        const endDate =
            addDaysToDateString(startDate, 6);

        let count = 0;

        allDates.forEach(date => {
            if (
                date >= startDate &&
                date <= endDate
            ) {
                count++;
            }
        });

        return count;
    };

    // ========================================
    // VALIDATE EACH SELECTED DATE
    // ========================================

    for (const date of newDates) {
        let best = 0;

        for (
            let offset = -6;
            offset <= 0;
            offset++
        ) {
            best = Math.max(
                best,
                countInStretch(
                    addDaysToDateString(date, offset)
                )
            );
        }

        if (best < 3) {
            const remaining = 3 - best;

            const noun =
                serviceType === "Dog Walking"
                    ? remaining === 1
                        ? "walk"
                        : "walks"
                    : remaining === 1
                        ? "drop-in visit"
                        : "drop-in visits";

            return {
                valid: false,
                message:
                    `Your ${formatDate(date)} visit needs ${remaining} more ${noun} ` +
                    `within the same 7 days to meet the 3-per-week minimum. ` +
                    `Your 3 days can cross into the next week, like Friday, Saturday and Sunday.`
            };
        }
    }

    return {
        valid: true
    };
}


// ========================================
// BOOKING SUBMIT
// ========================================

const bookingForm =
    document.getElementById(
        "booking-form"
    );


// ========================================
// BOOKING FIELD ERROR HELPERS
// ========================================

function clearBookingFieldErrors() {

    clearBookingTimeFirstError();

    document
        .querySelectorAll(
            ".booking-field-error"
        )
        .forEach(
            field => {

                field.classList.remove(
                    "booking-field-error"
                );


                field.removeAttribute(
                    "aria-invalid"
                );

            }
        );

}


function clearBookingFieldError(
    field
) {

    if (!field) {
        return;
    }


    field.classList.remove(
        "booking-field-error"
    );


    field.removeAttribute(
        "aria-invalid"
    );

}


// ========================================
// "PICK A TIME FIRST"
// ========================================
//
// Tapping a date on the calendar (or + Add Another Visit Time)
// before a time is picked: the time field turns red and shakes
// once, a short red line under it says what to do, and the
// screen scrolls up to it. Picking a time clears it.
// ========================================

function showBookingTimeFirstError(
    then
) {

    if (!bookingTime) {
        return;
    }

    if (!document.getElementById("booking-time-first-css")) {
        const style = document.createElement("style");
        style.id = "booking-time-first-css";
        style.textContent = `
            .booking-time-first { margin: 8px 2px 0; color: #D93025; font-size: 15px; font-weight: 700; line-height: 1.35; }
            body.client-portal-page #booking-form #time-window-wrapper.booking-time-missing > #time-window-label { color: #D93025 !important; }
            body.client-portal-page #booking-form #booking-time-windows .booking-time-row > .is-wrong,
            body.client-portal-page #booking-form #booking-time-windows .booking-time-row > .is-wrong:focus,
            body.client-portal-page #booking-form #booking-time-windows .booking-time-row > .is-wrong:focus-visible,
            body.client-portal-page #booking-form #booking-time-windows select.booking-field-error { border-color: #D93025 !important; background-color: #FFF5F4 !important; box-shadow: 0 0 0 3px rgba(217, 48, 37, .16) !important; outline: none !important; }
            .booking-shake { animation: booking-shake .42s ease; }
            @keyframes booking-shake { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-7px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(4px); } }
            @media (prefers-reduced-motion: reduce) { .booking-shake { animation: none; } }
        `;
        document.head.appendChild(style);
    }

    const wrapper =
        document.getElementById("time-window-wrapper");

    const label =
        String(document.getElementById("time-window-label")?.textContent || "").trim();

    const what =
        /start/i.test(label) ? "a start time"
            : /block/i.test(label) ? "a time block"
                : "a time window";

    bookingTime.classList.add("booking-field-error");
    bookingTime.setAttribute("aria-invalid", "true");

    // the app's own time button sits right before the list it fills in (client-polish.js)
    const shown =
        bookingTime.previousElementSibling?.classList?.contains("pis-cp-pick")
            ? bookingTime.previousElementSibling
            : bookingTime;

    shown.classList.add("is-wrong");
    wrapper?.classList.add("booking-time-missing");

    const text = `Choose ${what} first.`;     // short enough for one line on a small phone

    // one message, under the field: the app's own form errors (form-errors.js) when it is on the page
    if (window.PisFormErrors?.show) {
        document.getElementById("booking-time-first")?.remove();
        window.PisFormErrors.show(bookingTime, text, { scroll: false, focus: false });
    } else {
        let note = document.getElementById("booking-time-first");
        if (!note) {
            note = document.createElement("p");
            note.id = "booking-time-first";
            note.className = "booking-time-first";
            note.setAttribute("role", "alert");
        }
        const row = bookingTime.closest(".booking-time-row") || bookingTime;
        if (row.nextElementSibling !== note) {
            row.after(note);
        }
        note.textContent = text;
    }

    shown.classList.remove("booking-shake");
    void shown.offsetWidth;
    shown.classList.add("booking-shake");

    (wrapper || shown).scrollIntoView({
        behavior:
            window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center"
    });

    try {
        shown.focus({ preventScroll: true });
    } catch (error) {
        // not focusable right now
    }

}


function clearBookingTimeFirstError() {

    const wasShown =
        document.getElementById("time-window-wrapper")?.classList.contains("booking-time-missing");

    document.getElementById("booking-time-first")?.remove();

    if (wasShown && bookingTime) {
        window.PisFormErrors?.clear?.(bookingTime);
    }

    document.getElementById("time-window-wrapper")?.classList.remove("booking-time-missing");

    if (!bookingTime) {
        return;
    }

    bookingTime.classList.remove("booking-field-error");
    bookingTime.removeAttribute("aria-invalid");

    const shown = bookingTime.previousElementSibling;

    if (shown?.classList?.contains("pis-cp-pick")) {
        shown.classList.remove("is-wrong", "booking-shake");
    }

}


function focusBookingFieldError(
    field
) {

    if (!field) {
        return;
    }


    field.classList.add(
        "booking-field-error"
    );


    field.setAttribute(
        "aria-invalid",
        "true"
    );


    field.focus({
        preventScroll: true
    });


    field.scrollIntoView({
        behavior:
            window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches
                ? "auto"
                : "smooth",

        block:
            "center"
    });

}


// ========================================
// CLEAR BOOKING ERROR WHILE EDITING
// ========================================

[
    bookingPetSelect,
    serviceTypeSelect,
    serviceOptionSelect,
    bookingTime
]
    .filter(Boolean)
    .forEach(
        field => {

            field.addEventListener(
                "change",
                () => {

                    clearBookingFieldError(
                        field
                    );

                }
            );

        }
    );


if (bookingForm) {

    bookingForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            const message =
                document.getElementById(
                    "booking-message"
                );


            const button =
                document.getElementById(
                    "booking-submit-button"
                );


            message.textContent =
                "";


            clearBookingFieldErrors();


            const primaryPetId =
                Number(
                    bookingPetSelect.value
                );


            const additionalPetIds =
                getSelectedAdditionalPetIds();


            const serviceType =
                serviceTypeSelect.value;


            // ========================================
            // PRIMARY PET VALIDATION
            // ========================================

            if (!primaryPetId) {

                message.textContent =
                    "Please select a pet.";


                focusBookingFieldError(
                    bookingPetSelect
                );


                return;

            }


            // ========================================
            // SERVICE TYPE VALIDATION
            // ========================================

            if (!serviceType) {

                message.textContent =
                    "Please select a service.";


                focusBookingFieldError(
                    serviceTypeSelect
                );


                return;

            }


            // ========================================
            // DOG BOARDING
            // ========================================

            if (
                serviceType ===
                "Dog Boarding"
            ) {

                await submitBoardingBooking(
                    primaryPetId,
                    additionalPetIds,
                    message,
                    button
                );


                return;

            }


            // ========================================
            // STANDARD SERVICE DETAILS
            // ========================================

            const serviceOption =
                serviceOptionSelect.value;


            const timeWindow =
                bookingTime.value;


            // ========================================
            // SERVICE OPTION VALIDATION
            // ========================================

            if (!serviceOption) {

                const config =
                    SERVICE_CONFIG[
                        serviceType
                    ];


                const fieldName =
                    config?.optionLabel ||
                    "service option";


                message.textContent =
                    `Please select a ${fieldName.toLowerCase()}.`;


                focusBookingFieldError(
                    serviceOptionSelect
                );


                return;

            }


            // ========================================
            // TIME WINDOW VALIDATION
            // ========================================

            if (!timeWindow) {

                message.textContent =
                    serviceType ===
                        "Pet Sitting"
                        ? "Please select a start time."
                        : "Please select a preferred time window.";


                focusBookingFieldError(
                    bookingTime
                );


                return;

            }


            // ========================================
            // DATE VALIDATION
            // ========================================
            //
            // Dog Walking and Drop-In Visit keep the
            // existing 3 SERVICE DATES per week rule.
            //
            // Multiple visits on the same date still
            // count as only ONE service date toward
            // that weekly minimum.
            // ========================================
            
            if (
                serviceType ===
                    "Dog Walking" ||
                serviceType ===
                    "Drop-In Visit"
            ) {
            
                const validation =
                    await validateThreePerWeek(
                        serviceType
                    );
            
            
                if (
                    !validation.valid
                ) {
            
                    message.textContent = validation.message;
                    const calendar = document.getElementById("multi-date-booking");
                    if (window.PisFormErrors && calendar) { window.PisFormErrors.fromPageMessage(calendar); return; }
            
            
                    calendar?.scrollIntoView({
                        behavior:
                            window.matchMedia(
                                "(prefers-reduced-motion: reduce)"
                            ).matches
                                ? "auto"
                                : "smooth",
            
                        block:
                            "center"
                    });
            
            
                    return;
            
                }
            
            } else if (
                selectedVisits.length <
                1
            ) {
            
                message.textContent = "Please select at least one visit.";
                const calendar = document.getElementById("multi-date-booking");
                if (window.PisFormErrors && calendar) { window.PisFormErrors.fromPageMessage(calendar); return; }
            
            
                calendar?.scrollIntoView({
                    behavior:
                        window.matchMedia(
                            "(prefers-reduced-motion: reduce)"
                        ).matches
                            ? "auto"
                            : "smooth",
            
                    block:
                        "center"
                });
            
            
                return;
            
            }
            
            
            // ========================================
            // CHECK FOR EXPIRED SELECTED VISITS
            // ========================================

            const expiredVisit =
                selectedVisits.find(visit =>
                    hasBookingWindowEnded(
                        visit.date,
                        visit.timeWindow
                    )
                );

            if (expiredVisit) {
                message.textContent =
                    `The ${expiredVisit.timeWindow} window on ` +
                    `${formatDate(expiredVisit.date)} has already passed. ` +
                    "Remove that visit and choose a later time or date.";
                renderBookingCalendar();
                const pastCalendar = document.getElementById("selected-dates") || document.getElementById("multi-date-booking");
                if (pastCalendar) window.PisFormErrors?.fromPageMessage(pastCalendar);
                return;
            }

            // ========================================
            // REFRESH CAPACITY BEFORE CHECKOUT
            // ========================================
            //
            // Capacity is checked against each exact
            // DATE + TIME WINDOW pair.
            //
            // Example:
            //
            // Monday 7:00 AM - 10:00 AM
            //
            // is independent from:
            //
            // Monday 6:00 PM - 8:00 PM
            //
            // The database will still perform the final
            // authoritative capacity validation.
            // ========================================
            
            if (
                serviceType ===
                    "Dog Walking" ||
                serviceType ===
                    "Drop-In Visit"
            ) {
            
                await refreshPreferredTimeWindowAvailability();
            
            
                const conflictingVisit =
                    selectedVisits.find(
                        visit =>
                            hasSelectedVisitCapacityConflict(
                                visit.date,
                                visit.timeWindow
                            )
                    );
            
            
                if (
                    conflictingVisit
                ) {
            
                    message.textContent =
                        "One or more selected visits are no longer available. Please remove the unavailable visit or choose another time window.";
            
            
                    renderSelectedDates();
                const selectedVisitsSection =
                    document.getElementById("selected-dates") ||
                    document.getElementById("multi-date-booking");
                if (window.PisFormErrors && selectedVisitsSection) {
                    window.PisFormErrors.fromPageMessage(selectedVisitsSection);
                    return;
                }
            
            
                    selectedVisitsSection
                        ?.scrollIntoView({
                            behavior:
                                window.matchMedia(
                                    "(prefers-reduced-motion: reduce)"
                                ).matches
                                    ? "auto"
                                    : "smooth",
            
                            block:
                                "center"
                        });
            
            
                    return;
            
                }
            
            }

            // ========================================
            // SUBMIT THROUGH SECURE DATABASE RPC
            // ========================================
            //
            // IMPORTANT:
            //
            // We intentionally DO NOT send:
            //
            // - price
            // - pricing tier
            // - base price
            // - additional pet fee
            // - evening surcharge
            // - booking group ID
            //
            // Supabase determines all of those.
            //
            // Each selected visit now sends its own
            // date + time window.
            // ========================================
            
            button.disabled =
                true;
            
            
            button.textContent =
                "Preparing Checkout...";
            
            
            try {
            
                // ========================================
                // BUILD PER-VISIT CHECKOUT PAYLOAD
                // ========================================
            
                const checkoutVisits =
                    selectedVisits.map(
                        visit => ({
                            date:
                                visit.date,
            
                            time_window:
                                visit.timeWindow
                        })
                    );
            
            
                const {
                    data,
                    error
                } =
                    await supabaseClient
                        .rpc(
                            "create_booking_checkout",
                            {
            
                                p_service_type:
                                    serviceType,
            
                                p_service_option:
                                    serviceOption,
            
                                p_visits:
                                    checkoutVisits,
            
                                p_primary_pet_id:
                                    primaryPetId,
            
                                p_additional_pet_ids:
                                    additionalPetIds
            
                            }
                        );
            
            
                if (error) {
            
                    throw error;
            
                }
            
            
                console.log(
                    "Secure booking created:",
                    data
                );
            
            
                // ========================================
                // CHECKOUT CREATED
                // ========================================
                
                const checkout =
                    Array.isArray(data)
                        ? data[0]
                        : data;
                
                
                if (
                    !checkout?.checkout_id
                ) {
                
                    throw new Error(
                        "Checkout was created but no checkout ID was returned."
                    );
                
                }
                
                
                // ========================================
                // SAVE BOOKING DRAFT
                // ========================================
                //
                // Preserve the client's booking selections
                // before leaving the portal for checkout.
                //
                // This lets us safely restore:
                //
                // - primary pet
                // - additional pets
                // - service type
                // - duration / package
                // - every selected visit time
                // - every selected date
                // - exact date + time visit pairs
                //
                // when the client chooses Edit Booking or
                // returns with the browser back gesture.
                // ========================================

                const bookingDraft = {

                    version:
                        1,

                    checkoutId:
                        String(
                            checkout.checkout_id
                        ),

                    primaryPetId:
                        primaryPetId,

                    additionalPetIds:
                        [
                            ...additionalPetIds
                        ],

                    serviceType:
                        serviceType,

                    serviceOption:
                        serviceOption,

                    timeWindows:
                        getSelectedBookingTimeWindows(),

                    selectedVisits:
                        selectedVisits.map(
                            visit => ({

                                date:
                                    visit.date,

                                timeWindow:
                                    visit.timeWindow

                            })
                        ),

                    selectedDates:
                        [
                            ...selectedDates
                        ],

                    calendarYear:
                        calendarYear,

                    calendarMonth:
                        calendarMonth,

                    savedAt:
                        Date.now()

                };

                try {
                
                    const serializedBookingDraft =
                        JSON.stringify(
                            bookingDraft
                        );
                
                
                    window.sessionStorage.setItem(
                        "paws-in-stride-booking-draft",
                        serializedBookingDraft
                    );
                
                
                    window.localStorage.setItem(
                        "paws-in-stride-booking-draft",
                        serializedBookingDraft
                    );
                
                }
                catch (
                    draftError
                ) {
                
                    console.warn(
                        "Booking draft could not be saved:",
                        draftError
                    );
                
                }


                // ========================================
                // GO TO PAYMENT PAGE
                // ========================================

                message.textContent =
                    "Opening secure checkout...";


                window.location.href =
                    `./payment.html?checkout=${encodeURIComponent(checkout.checkout_id)}`;

            }
            catch (
                error
            ) {

                console.error(
                    "Secure booking error:",
                    error
                );




                // ========================================
                // SERVER VALIDATION MESSAGE
                // ========================================

                const serverMessage =
                    String(
                        error?.message ||
                        ""
                    );


                if (
                    serverMessage.includes(
                        "require at least 3 service dates per week"
                    )
                ) {

                    message.textContent = "Dog Walking and Drop-In bookings require at least 3 service dates per week.";
                const weekCalendar = document.getElementById("multi-date-booking");
                if (weekCalendar) window.PisFormErrors?.fromPageMessage(weekCalendar);
            }
                else if (
                    serverMessage.includes(
                        "time window just filled up"
                    )
                ) {

                    message.textContent =
                        serverMessage;

                }
                else if (
                    serverMessage.includes(
                        "Pricing is unavailable"
                    )
                ) {

                    message.textContent =
                        "Pricing is currently unavailable for this service. Please try again.";

                }
                else if (
                    serverMessage.includes(
                        "does not belong to this account"
                    )
                ) {

                    message.textContent =
                        "One of the selected pets could not be verified for your account.";

                }
                else {

                    message.textContent =
                        "We couldn't submit your service request. Please try again.";

                }

            }
            finally {

                button.disabled =
                    false;


                button.textContent =
                    "Continue";

            }

        }
    );

}

// ========================================
// BOARDING SUBMIT
// ========================================

async function submitBoardingBooking(
    primaryPetId,
    additionalPetIds,
    message,
    button
) {

    const dropoff =
        boardingDropoff.value;


    const pickup =
        boardingPickup.value;


    const pickupWindow =
        boardingPickupWindow.value;


    const nights =
        getBoardingNightCount();


    // ========================================
    // BOARDING VALIDATION
    // ========================================

    if (
        !dropoff ||
        !pickup ||
        !pickupWindow ||
        nights < 1
    ) {

        message.textContent = "Please complete your boarding dates and pickup time.";
        if (window.PisFormErrors) {
            message.textContent = "";
            if (!dropoff) window.PisFormErrors.show(boardingDropoff, "Pick your drop-off date.");
            else if (!pickup) window.PisFormErrors.show(boardingPickup, "Pick your pickup date.");
            else if (nights < 1) window.PisFormErrors.show(boardingPickup, "Pickup needs to be at least one night after drop-off.");
            else window.PisFormErrors.show(boardingPickupWindow, "Choose a pickup time.");
        }
        return;

    }


    // ========================================
    // SUBMIT THROUGH SECURE DATABASE RPC
    // ========================================
    //
    // The browser does NOT calculate or send
    // the boarding price.
    //
    // Supabase determines:
    //
    // - pricing tier
    // - nightly base price
    // - number of pets
    // - number of nights
    // - extended pickup fee
    // - holiday fees
    // - final checkout total
    //
    // No real visits are created yet.
    // ========================================

    button.disabled =
        true;


    button.textContent =
        "Preparing Checkout...";


    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .rpc(
                    "create_booking_checkout",
                    {

                        p_service_type:
                            "Dog Boarding",

                        p_service_option:
                            null,

                        p_dates:
                            null,

                        p_time_window:
                            null,

                        p_primary_pet_id:
                            primaryPetId,

                        p_additional_pet_ids:
                            additionalPetIds,

                        p_boarding_dropoff:
                            dropoff,

                        p_boarding_pickup:
                            pickup,

                        p_boarding_pickup_window:
                            pickupWindow

                    }
                );


        if (error) {

            throw error;

        }


        console.log(
            "Secure boarding checkout created:",
            data
        );


        // ========================================
        // CHECKOUT CREATED
        // ========================================

        const checkout =
            Array.isArray(data)
                ? data[0]
                : data;


        if (
            !checkout?.checkout_id
        ) {

            throw new Error(
                "Checkout was created but no checkout ID was returned."
            );

        }


        // ========================================
        // GO TO PAYMENT PAGE
        // ========================================

        message.textContent =
            "Opening secure checkout...";


        window.location.href =
            `./payment.html?checkout=${encodeURIComponent(checkout.checkout_id)}`;

    }
    catch (
        error
    ) {

        console.error(
            "Secure boarding error:",
            error
        );


        // ========================================
        // SERVER VALIDATION MESSAGE
        // ========================================

        const serverMessage =
            String(
                error?.message ||
                ""
            );


        if (
            serverMessage.includes(
                "Pricing is unavailable"
            )
        ) {

            message.textContent =
                "Boarding pricing is currently unavailable. Please try again.";

        }
        else if (
            serverMessage.includes(
                "pickup must be after"
            )
        ) {

            message.textContent = "Your pickup date must be after your drop-off date.";
                window.PisFormErrors?.fromPageMessage(boardingPickup);
            }
        else if (
            serverMessage.includes(
                "Invalid boarding pickup"
            )
        ) {

            message.textContent = "Please select a valid boarding pickup time.";
                window.PisFormErrors?.fromPageMessage(boardingPickupWindow);
            }
        else if (
            serverMessage.includes(
                "does not belong to this account"
            )
        ) {

            message.textContent =
                "One of the selected pets could not be verified for your account.";

        }
        else {

            message.textContent =
                "We couldn't submit your boarding request. Please try again.";

        }

    }
    finally {

        button.disabled =
            false;


        button.textContent =
            "Continue";

    }

}

// ========================================
// RESET BOOKING
// ========================================

function resetBookingForm() {

    clearBookingTimeFirstError();

    // ========================================
    // CLEAR BOOKING SELECTION STATE
    // ========================================

    selectedVisits =
        [];


    selectedDates =
        [];


    selectedDateCapacityConflicts.clear();


    lastSelectedTimeWindow =
        "";


    clearTimeWindowConflictError();

    clearTimeWindowCapacityHelp();


    // ========================================
    // RESET FORM CONTROLS
    // ========================================

    bookingForm.reset();


    document.getElementById(
        "service-option-wrapper"
    ).style.display =
        "none";


    document.getElementById(
        "time-window-wrapper"
    ).style.display =
        "none";


    document.getElementById(
        "multi-date-booking"
    ).style.display =
        "none";


    document.getElementById(
        "boarding-booking"
    ).style.display =
        "none";


    document.getElementById(
        "additional-pets-wrapper"
    ).style.display =
        "none";


    // ========================================
    // REFRESH BOOKING UI
    // ========================================

    renderSelectedDates();

    renderBookingCalendar();

    updateBookingTotal();

}


// ========================================
// REFRESH UPCOMING
// ========================================

async function refreshUpcomingVisits() {

    const {
        data,
        error
    } =
        await supabaseClient
            .from("visits")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .order(
                "visit_date",
                {
                    ascending: true
                }
            );


    if (error) {

        console.error(
            error
        );

        return;

    }


    currentVisits =
        data || [];


    currentVisitPets =
        [];


    const visitIds =
        currentVisits.map(
            visit => visit.id
        );


    if (
        visitIds.length > 0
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


        if (visitPetsError) {

            console.error(
                "Visit pets refresh error:",
                visitPetsError
            );

        } else {

            currentVisitPets =
                visitPets || [];

        }

    }


    renderUpcomingCalendar();

    if (activeClientVisitReportId) {
        const reportMount = document.getElementById(`client-visit-report-${activeClientVisitReportId}`) ||
            document.getElementById('client-desktop-visit-report');
        if (!reportMount?.getClientRects().length) activeClientVisitReportId = null;
    }
    if (!activeClientVisitReportId) renderSelectedUpcomingServices();

    renderMobileHomeDashboard();

}

// ========================================
// CLIENT BOARDING DATA AND UPDATES
// ========================================

// ========================================
// CLIENT BOARDING WALK HISTORY
// ========================================

// A boarding stay's updates can show in a popup (clientBoardingViewer) or right inside
// that night's visit screen (state.inline), where only that day's updates are shown (state.day).
const isLiveClientBoardingState = state => Boolean(state) && (state.inline ? state.dialog.isConnected : clientBoardingViewer === state);

async function loadClientBoardingWalks(state, reset = false) {
    if (state.walkBusy || !isLiveClientBoardingState(state)) return;
    state.walkBusy = true;
    const mount = state.dialog.querySelector("[data-client-boarding-walks]");
    const message = state.dialog.querySelector("[data-client-boarding-walk-message]");
    const more = state.dialog.querySelector("[data-client-boarding-walk-more]");
    const refresh = state.dialog.querySelector("[data-client-boarding-walk-refresh]");
    more.disabled = refresh.disabled = true;
        refresh.hidden = true;   // walks update live; Try Again only shows if loading fails
    // Inside a visit screen the walks already shown stay up until the new list arrives (no blank flash).
    const keepShown = Boolean(reset && state.inline && mount.children.length);
    if (reset) { state.walkOffset = 0; state.walkSeen = new Set(); if (!keepShown) mount.innerHTML = ""; }
    if (!keepShown) message.textContent = "Loading walks…";
    try {
                let walkQuery = supabaseClient.from("visit_walks")
            .select("id, boarding_stay_id, boarding_date, started_at, ended_at, duration_seconds, distance_meters, point_count")
            .eq("boarding_stay_id", state.stay.id).eq("status", "completed");
        if (state.day) walkQuery = walkQuery.eq("boarding_date", state.day);
        const { data, error } = await walkQuery
            .order("started_at", { ascending: false }).order("id", { ascending: false })
            .range(state.walkOffset || 0, (state.walkOffset || 0) + 19);
        if (error) throw error;
        if (!isLiveClientBoardingState(state)) return;
                state.walkSeen ||= new Set();
        if (keepShown) mount.innerHTML = "";
        const rows = data || [];
        const newRows = rows.filter(w => !state.walkSeen.has(w.id));
        mount.insertAdjacentHTML("beforeend", newRows.map(walk => `<article class="client-boarding-walk">
            <strong>${escapeHtml(clientBoardingTimestamp(walk.started_at))}</strong>
            <p>${escapeHtml(formatClientWalkDuration(walk.duration_seconds || 0))} · ${(Number(walk.distance_meters || 0) / 1609.344).toFixed(2)} mi</p>
            <button type="button" class="secondary-button" data-client-boarding-walk-route="${walk.id}">View Walk Route</button>
            <div id="client-walk-route-map-boarding-${walk.id}" class="boarding-walk-map" data-client-boarding-walk-map="${walk.id}" hidden></div>
        </article>`).join(""));
        rows.forEach(w => state.walkSeen.add(w.id));
        state.walkOffset = (state.walkOffset || 0) + rows.length;
        more.hidden = rows.length < 20;
        more.textContent = "Load More Walks";
                message.textContent = state.walkSeen.size
            ? (state.day ? "" : "Completed walks during this stay.")
            : (state.day ? "No finished walks yet today." : "Completed walks will appear here when available.");
    } catch (error) {
        console.error("Boarding walks error:", error);
        message.textContent = "Walks couldn't load.";
        refresh.hidden = false;
    } finally { state.walkBusy = false; more.disabled = refresh.disabled = false; }
}

async function showClientBoardingWalkRoute(state, button) {
    const id = button.dataset.clientBoardingWalkRoute;
    const mount = state.dialog.querySelector(`[data-client-boarding-walk-map="${id}"]`);
    if (!mount || button.disabled) return;
    button.disabled = true; mount.hidden = false; mount.textContent = "Loading route…";
    try {
        const points = [];
        let sequence = -1;
        while (true) {
            const { data, error } = await supabaseClient.from("visit_walk_points")
                .select("sequence_number, latitude, longitude")
                .eq("walk_id", Number(id)).gt("sequence_number", sequence)
                .order("sequence_number", { ascending: true }).limit(1000);
                        if (error) throw error;
            if (!isLiveClientBoardingState(state)) return;
            if (!data?.length) break;
            points.push(...data); sequence = data.at(-1).sequence_number;
            if (data.length < 1000) break;
        }
        if (!mount.isConnected) return;
        if (points.length < 2) { mount.textContent = "Not enough GPS points to display this route."; return; }
        if (!window.google?.maps) { mount.innerHTML = `<p class="client-route-problem" data-pis-tone="error">The map could not load. Refresh the page and try again.</p>`; return; }
        mount.textContent = "";
        renderClientGoogleWalkRoute(`boarding-${id}`, points);
    } catch (error) {
        console.error("Boarding walk route error:", error);
        mount.innerHTML = `<p class="client-route-problem" data-pis-tone="error">This route could not be loaded. Please try again.</p>`;
    } finally { button.disabled = false; }
}



const clientBoardingData = {
    userId: null, stays: [], latest: null, loaded: false,
    loadedAt: 0, request: null, error: null
};
let clientBoardingViewer = null;
let clientBoardingOpenPromise = null;
let clientHomeRenderVersion = 0;

function isClientBoardingService(visit) {
    return ["dog boarding", "dog_boarding"].includes(
        String(visit?.service_type || "").trim().toLowerCase()
    );
}

function clientBoardingDate(date) {
    return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
        timeZone: "UTC", month: "short", day: "numeric", year: "numeric"
    });
}

function clientBoardingTimestamp(value) {
    return new Date(value).toLocaleString("en-US", {
        timeZone: "America/Chicago", month: "short", day: "numeric",
        hour: "numeric", minute: "2-digit"
    });
}

function getClientBoardingStay(visit) {
    if (clientBoardingData.userId !== currentUser?.id) return null;
    return clientBoardingData.stays.find(stay => stay.booking_group_id === visit.booking_group_id) || null;
}

function getClientBoardingPetNames(stay) {
    const visit = currentVisits.find(v => Number(v.id) === Number(stay.primary_visit_id));
    return visit ? getPetsForVisit(visit).map(pet => pet.name || "Pet").join(" & ") || "Your pet" : "Your pet";
}

async function loadClientBoardingData(force = false) {
    const userId = currentUser?.id;
    if (!userId) return;
    if (clientBoardingData.request) {
        await clientBoardingData.request;
        if (clientBoardingData.userId !== userId || force) return loadClientBoardingData(force);
        return;
    }
    if (!force && clientBoardingData.userId === userId &&
        Date.now() - clientBoardingData.loadedAt < 30000) return;

    if (clientBoardingData.userId !== userId) {
        clientBoardingData.stays = [];
        clientBoardingData.latest = null;
        clientBoardingData.loaded = false;
    }
    clientBoardingData.userId = userId;
    clientBoardingData.request = (async () => {
        try {
            const result = await supabaseClient.from("boarding_stays").select("*").eq("client_id", userId);
            if (result.error) throw result.error;
            let latest = null;
            const stays = result.data || [];
            if (stays.length) {
                const updates = await supabaseClient.from("boarding_updates")
                    .select("id, stay_id, update_date, notes, published_at, boarding_update_photos(storage_path, sort_order)")
                    .in("stay_id", stays.map(s => s.id)).not("published_at", "is", null)
                    .order("published_at", { ascending: false }).order("id", { ascending: false })
                    .limit(1).maybeSingle();
                if (updates.error) throw updates.error;
                latest = updates.data;
            }
            if (currentUser?.id !== userId) return;
            clientBoardingData.stays = stays;
            clientBoardingData.latest = latest;
            clientBoardingData.error = null;
            clientBoardingData.loaded = true;
        } catch (error) {
            if (currentUser?.id === userId) {
                clientBoardingData.error = error;
                clientBoardingData.loaded = false;
            }
            console.error("Boarding updates could not be loaded:", error);
        } finally {
            clientBoardingData.loadedAt = Date.now();
        }
    })();
    try { await clientBoardingData.request; }
    finally { clientBoardingData.request = null; }
}

function getClientBoardingCalendarEntries() {
    const entries = [...currentVisits];
    const groups = new Set();
    for (const visit of currentVisits) {
        if (!isClientBoardingService(visit) || !visit.booking_group_id || groups.has(visit.booking_group_id)) continue;
        groups.add(visit.booking_group_id);
        const stay = getClientBoardingStay(visit);
        if (stay?.status === "cancelled") continue;
        const nights = currentVisits.filter(v => v.booking_group_id === visit.booking_group_id &&
            String(v.status || "").toLowerCase() !== "cancelled")
            .sort((a, b) => String(a.visit_date).localeCompare(String(b.visit_date)));
        if (!nights.length) continue;
        const last = nights[nights.length - 1];
        const nextDay = new Date(`${last.visit_date}T12:00:00Z`);
        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        const pickupDate = stay?.started_at ? stay.pickup_date : nextDay.toISOString().slice(0, 10);
        entries.push({ ...last, visit_date: pickupDate, boarding_pickup_display_only: true });
    }
    return entries;
}

// During a stay, each night is done once the next day starts; the pickup day
// stays open until the stay ends.
function isClientBoardingNightDone(visit, stay) {
    return stay?.status === "active" && !visit.boarding_pickup_display_only &&
        String(visit.status || "").toLowerCase() !== "cancelled" &&
        String(visit.visit_date || "") < getLocalDateString();
}

function isClientCalendarVisitComplete(visit) {
    if (isClientBoardingService(visit)) {
        const stay = getClientBoardingStay(visit);
        return stay?.status === "completed" || isClientBoardingNightDone(visit, stay);
    }
    return String(visit.status || "").toLowerCase() === "completed" || Boolean(visit.completed_at);
}

function buildClientBoardingServiceCard(visit) {
    const stay = getClientBoardingStay(visit);
    const pickup = Boolean(visit.boarding_pickup_display_only);
        const nightDone = clientBoardingData.loaded && isClientBoardingNightDone(visit, stay);
    const status = !clientBoardingData.loaded ? "Status temporarily unavailable" :
        nightDone ? "Night complete" :
        stay?.status === "active" ? "Boarding with us" :
        stay?.status === "completed" ? "Boarding complete" : "Booked";
    const pets = getPetsForVisit(visit);
    const canCancel = clientBoardingData.loaded && !stay?.started_at && !pickup &&
        !["completed", "checked_in", "cancelled"].includes(String(visit.status || "").toLowerCase()) &&
        !visit.checked_in_at && !visit.completed_at;
        return `<div class="upcoming-service-card ${nightDone ? "upcoming-service-card-completed" : stay?.status === "active" ? "upcoming-service-card-in-progress" :
        stay?.status === "completed" ? "upcoming-service-card-completed" : ""} ${(typeof pisKindClass === "function" ? pisKindClass(visit) : "")}">
        <div class="upcoming-service-card-header"><div class="pis-card-head">${(typeof pisKindIconHtml === "function" ? pisKindIconHtml(visit) : "")}<strong>${pickup ? "Boarding pickup" : "Dog Boarding"}</strong></div>
            <span class="service-status">${escapeHtml(status)}</span></div>
        <div class="service-pet-chips">${pets.map(p => `<span class="service-pet-chip">${escapeHtml(p.name)}</span>`).join("")}</div>
        ${stay ? `<p>${escapeHtml(clientBoardingDate(stay.dropoff_date))} → ${escapeHtml(clientBoardingDate(stay.pickup_date))}</p>` : ""}
        <div class="upcoming-service-row"><span>${pickup ? "Pickup window" : "Reserved night"}</span>
            <strong>${pickup ? escapeHtml(stay?.pickup_window || visit.time_window || "Arrange with us") : `$${Number(visit.price || 0).toFixed(2)}`}</strong></div>
        ${pickup ? "" : `<div class="upcoming-service-row"><span>Payment</span><strong>${escapeHtml(formatStatus(visit.payment_status))}</strong></div>`}
                ${stay?.started_at ? buildClientBoardingDaySection(visit, stay) :
            "<p>Photos and care updates will appear here during your pet’s stay.</p>"}
        ${canCancel ? `<div class="upcoming-service-actions"><button type="button" class="client-cancel-service-button"
            data-client-cancel-visit="${Number(visit.id)}">Cancel Service</button></div>` : ""}
    </div>`;
}

// That night's updates and walks, right in its visit screen. The live walk card
// (live-hero.js) shows on top while a walk is happening.
function buildClientBoardingDaySection(visit, stay) {
    const day = String(visit.visit_date || "");
    const liveWalk = currentClientLiveWalks.get(Number(visit.id)) || null;
    const hero = liveWalk && typeof window.buildClientLiveHero === "function"
        ? window.buildClientLiveHero(visit, { state: "checked_in" }, liveWalk) : "";
    return `${hero}
        <section class="client-boarding-inline" data-boarding-inline="${escapeHtml(stay.id)}" data-boarding-day="${escapeHtml(day)}">
            <h4 class="client-inline-heading">${stay.status === "active" ? "Today’s Updates" : "Updates"}</h4>
            <div data-client-boarding-feed></div><p data-client-boarding-feed-message role="status"></p>
            <button type="button" class="secondary-button" data-client-boarding-more hidden>Load More</button>
            <section class="client-boarding-walk-section"><h3>Walks</h3>
                <div data-client-boarding-walks></div><p data-client-boarding-walk-message role="status"></p>
                <button type="button" class="secondary-button" data-client-boarding-walk-refresh hidden>Try Again</button>
                <button type="button" class="secondary-button" data-client-boarding-walk-more hidden>Load More Walks</button></section>
        </section>`;
}

// Fill each boarding day section once it is on the page. The last result is kept,
// so a refresh redraws it straight away and then quietly updates it.
const clientBoardingInlineCache = new Map();
// what each night's section last showed once fully loaded, whichever copy of it was loading
const clientBoardingInlineKept = new Map();
function fillClientBoardingDaySections() {
    document.querySelectorAll("[data-boarding-inline]:not([data-filled])").forEach(section => {
        section.dataset.filled = "1";
        const stay = clientBoardingData.stays.find(s => s.id === section.dataset.boardingInline);
        if (!stay) return;
        const key = `${stay.id}:${section.dataset.boardingDay}`;
        const saved = clientBoardingInlineCache.get(key);
        const state = { dialog: section, stay, day: section.dataset.boardingDay, inline: true, offset: 0, seen: new Set(), busy: false };
        const keptHtml = clientBoardingInlineKept.get(key) || saved?.html;
        if (keptHtml) section.innerHTML = keptHtml;
        section.querySelector("[data-client-boarding-more]").onclick = () => void loadClientBoardingFeed(state);
        section.querySelector("[data-client-boarding-walk-refresh]").onclick = () => void loadClientBoardingWalks(state, true);
        section.querySelector("[data-client-boarding-walk-more]").onclick = () => void loadClientBoardingWalks(state);
        section.querySelector("[data-client-boarding-walks]").addEventListener("click", event => {
            const button = event.target.closest("[data-client-boarding-walk-route]");
            if (button) void showClientBoardingWalkRoute(state, button);
        });
        clientBoardingInlineCache.set(key, state);
        void Promise.all([loadClientBoardingFeed(state, true), loadClientBoardingWalks(state, true)])
            .then(() => {
                // kept even if the visit screen redrew this section while it loaded (a redraw then
                // shows it straight away instead of "Loading walks..." and no updates)
                state.html = section.innerHTML;
                clientBoardingInlineKept.set(key, state.html);
            });
    });
}
new MutationObserver(() => {
    if (document.querySelector("[data-boarding-inline]:not([data-filled])")) fillClientBoardingDaySections();
}).observe(document.documentElement, { childList: true, subtree: true });

async function signedClientBoardingPhoto(path) {
    if (!path) return null;
    if (window.PisPhotosReady) return window.PisPhotosReady.signed(VISIT_MEDIA_BUCKET, path);   // same link for 50 minutes
    const result = await supabaseClient.storage.from(VISIT_MEDIA_BUCKET).createSignedUrl(path, 3600);
    return result.error ? null : result.data?.signedUrl || null;
}

// Boarding photos are stored as <first night's visit id>/boarding-<update request id>-<photo id>.jpg.
// If an update comes back without its photo list, look for its files in storage.
async function listClientBoardingStoredPhotos(stay) {
    if (!stay?.primary_visit_id) return [];
    const folder = String(stay.primary_visit_id);
    const { data, error } = await supabaseClient.storage.from(VISIT_MEDIA_BUCKET)
        .list(folder, { limit: 1000, search: "boarding-", sortBy: { column: "created_at", order: "asc" } });
    if (error) return [];
    return (data || []).filter(file => /^boarding-.+\.jpg$/i.test(file.name || ""))
        .map(file => ({ ...file, path: `${folder}/${file.name}` }));
}

async function openClientBoardingUpdates(stayId) {
    if (clientBoardingOpenPromise) return clientBoardingOpenPromise;
    clientBoardingOpenPromise = loadAndOpenClientBoardingUpdates(stayId);
    try { await clientBoardingOpenPromise; }
    catch (error) { console.error(error); (window.pisNotice || window.alert)("Boarding updates could not be loaded. Please try again."); }
    finally { clientBoardingOpenPromise = null; }
}

async function loadAndOpenClientBoardingUpdates(stayId) {
    if (clientBoardingViewer) {
        clientBoardingViewer.dialog.close();
    }
    await loadClientBoardingData(true);
    const stay = clientBoardingData.stays.find(s => s.id === stayId);
    if (!clientBoardingData.loaded || !stay) {
        (window.pisNotice || window.alert)("Boarding updates could not be loaded. Please try again."); return;
    }
    const dialog = document.createElement("dialog");
    dialog.className = "client-boarding-dialog";
    dialog.setAttribute("aria-labelledby", "client-boarding-dialog-title");
    dialog.innerHTML = `<header class="client-boarding-dialog-header">
        ${typeof pisKindIconHtml === "function" ? pisKindIconHtml({ service_type: "Dog Boarding" }, "pis-head-icon") : ""}
        <div><small>BOARDING UPDATES</small><h2 id="client-boarding-dialog-title">${escapeHtml(getClientBoardingPetNames(stay))}</h2>
        <p>${escapeHtml(clientBoardingDate(stay.dropoff_date))} → ${escapeHtml(clientBoardingDate(stay.pickup_date))}</p></div>
        <button type="button" data-boarding-view-close aria-label="Close boarding updates">×</button></header>
        <div class="client-boarding-dialog-body"><p>${stay.status === "active" ? "Boarding with us" : "Boarding complete"}</p>
        <section class="client-boarding-walk-section"><h3>Boarding Walks</h3>
        <div data-client-boarding-walks></div><p data-client-boarding-walk-message role="status"></p>
        <button type="button" class="secondary-button" data-client-boarding-walk-refresh hidden>Try Again</button>
        <button type="button" class="secondary-button" data-client-boarding-walk-more hidden>Load More Walks</button></section>
        <div data-client-boarding-feed></div><p data-client-boarding-feed-message role="status"></p>
        <button type="button" class="secondary-button" data-client-boarding-more>Load More</button></div>`;
    const state = { dialog, stay, offset: 0, seen: new Set(), busy: false };
    clientBoardingViewer = state;
    document.body.appendChild(dialog);
    dialog.querySelector("[data-boarding-view-close]").onclick = () => dialog.close();
    dialog.addEventListener("close", () => {
        dialog.remove();
        if (clientBoardingViewer === state) clientBoardingViewer = null;
    });
    dialog.querySelector("[data-client-boarding-more]").onclick = () => void loadClientBoardingFeed(state);
    dialog.querySelector("[data-client-boarding-walk-refresh]").onclick = () => void loadClientBoardingWalks(state, true);
    dialog.querySelector("[data-client-boarding-walk-more]").onclick = () => void loadClientBoardingWalks(state);
    dialog.querySelector("[data-client-boarding-walks]").addEventListener("click", event => {
        const button = event.target.closest("[data-client-boarding-walk-route]");
        if (button) void showClientBoardingWalkRoute(state, button);
    });
    // the walking paws until the updates, walks and first photos are in, then all at once (photos-ready.js)
    let job = null;
    try {
        dialog.showModal();
        job = window.PisPhotosReady?.begin(dialog.querySelector(".client-boarding-dialog-body"), { label: "Loading Updates", color: "#e07a1f" }) || null;
        await Promise.all([loadClientBoardingFeed(state), loadClientBoardingWalks(state, true)]);
        await window.PisPhotosReady?.ready(job);
    }
    catch (error) {
        window.PisPhotosReady?.finish(job);
        dialog.remove(); clientBoardingViewer = null;
        console.error(error); (window.pisNotice || window.alert)("Boarding updates could not be opened. Please refresh and try again.");
    }
}

async function loadClientBoardingFeed(state, refresh = false) {
    if (state.busy || !isLiveClientBoardingState(state)) return;
    state.busy = true;
    const button = state.dialog.querySelector("[data-client-boarding-more]");
    const message = state.dialog.querySelector("[data-client-boarding-feed-message]");
    button.disabled = true;
    if (!refresh) message.textContent = "Loading updates…";
    try {
                let feedQuery = supabaseClient.from("boarding_updates")
            .select("id, request_id, update_date, notes, published_at, boarding_update_photos(storage_path, caption, sort_order), boarding_update_pet_care(pet_id, fed, fresh_water, pee, poop)")
            .eq("stay_id", state.stay.id).not("published_at", "is", null);
        if (state.day) feedQuery = feedQuery.eq("update_date", state.day);
        const { data, error } = await feedQuery
            .order("published_at", { ascending: false }).order("id", { ascending: false })
            .range(refresh ? 0 : state.offset, refresh ? Math.max(20, state.offset) - 1 : state.offset + 19);
        if (error) throw error;
        const rows = data || [];
        const signature = JSON.stringify(rows);
        if (refresh && state.liveSignature === signature) return;
        let stored = null;
        for (const row of rows) {
            if ((row.boarding_update_photos || []).length || !row.request_id) continue;
            stored ||= await listClientBoardingStoredPhotos(state.stay);
            row.boarding_update_photos = stored.filter(file => file.name.startsWith(`boarding-${row.request_id}-`))
                .map((file, index) => ({ storage_path: file.path, caption: "", sort_order: index }));
        }
        const cards = await Promise.all(rows.filter(row => refresh || !state.seen.has(row.id)).map(async row => {
            const photos = await Promise.all((row.boarding_update_photos || [])
                .sort((a, b) => a.sort_order - b.sort_order)
                .map(async photo => ({ ...photo, url: await signedClientBoardingPhoto(photo.storage_path) })));
            return `<article class="client-boarding-update">
                <h3>${escapeHtml(clientBoardingDate(row.update_date))}</h3>
                <small>Shared ${escapeHtml(clientBoardingTimestamp(row.published_at))}</small>
                ${row.notes ? `<p class="client-boarding-note">${escapeHtml(row.notes)}</p>` : ""}
                ${(row.boarding_update_pet_care || []).map(care => {
                    const labels = [
                        ["fed", "Fed"],
                        ["fresh_water", "Fresh Water"],
                        ["pee", "Pee"],
                        ["poop", "Poop"]
                    ].filter(([key]) => care[key]).map(([, label]) => label);

                    if (!labels.length) return "";

                    const petName = currentPets.find(
                        pet => Number(pet.id) === Number(care.pet_id)
                    )?.name || "Pet";

                    return `
                        <div class="client-boarding-care-pet">
                            <strong>${escapeHtml(petName)}</strong>
                            <div class="client-visit-report-care-grid">
                                ${labels.map(label => `
                                    <span class="client-visit-report-care-item">
                                        <span class="client-visit-report-care-check" aria-hidden="true">✓</span>
                                        ${escapeHtml(label)}
                                    </span>
                                `).join("")}
                            </div>
                        </div>
                    `;
                }).join("")}
                <div class="client-boarding-photo-grid">${photos.map(photo => photo.url ?
                    `<a href="${escapeHtml(photo.url)}" target="_blank" rel="noopener noreferrer"><img
                        src="${escapeHtml(photo.url)}" alt="${escapeHtml(photo.caption || "Boarding photo")}" loading="lazy"></a>` :
                    "<span>Photo temporarily unavailable</span>").join("")}</div>
            </article>`;
                }));
        if (!isLiveClientBoardingState(state)) return;
        const feed = state.dialog.querySelector("[data-client-boarding-feed]");
        if (refresh) { feed.innerHTML = cards.join(''); state.seen.clear(); }
        else feed.insertAdjacentHTML("beforeend", cards.join(""));
        state.liveSignature = refresh ? signature : null;
        rows.forEach(row => state.seen.add(row.id));
        state.offset = refresh ? rows.length : state.offset + rows.length;
        button.hidden = rows.length < (refresh ? Math.max(20, state.offset) : 20);
        button.textContent = "Load More";
                message.textContent = state.seen.size ? "Tap a photo to view it full size." :
            (state.day ? "Photos and updates from this day will show up here." : "We’ll share photos and updates here during your pet’s stay.");
        if (state.inline) state.html = state.dialog.innerHTML;
    } catch (error) {
        console.error("Boarding feed error:", error);
        message.textContent = "Updates couldn't load.";
        button.textContent = "Try Again";
        button.hidden = false;
    } finally { state.busy = false; button.disabled = false; }
}

document.addEventListener("click", event => {
    const button = event.target.closest("[data-client-boarding-view]");
    if (!button || button.disabled) return;
    event.preventDefault();
    void openClientBoardingUpdates(button.dataset.clientBoardingView);
});

// These reads work even when the new tables have not been added to Realtime.
// They refresh while the portal is visible; push delivery is wired separately.
function refreshVisibleClientBoarding() {
    if (window.PawsLiveSync) { window.PawsLiveSync.queue('boarding_stays'); return; }
    if (!currentUser?.id || document.hidden || currentProfile?.role === "admin") return;
    clientBoardingData.loadedAt = 0;
    void renderMobileHomeDashboard();
}
window.addEventListener("focus", refreshVisibleClientBoarding);
window.addEventListener("online", refreshVisibleClientBoarding);
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshVisibleClientBoarding();
});
window.setInterval(refreshVisibleClientBoarding, 45000);


// ========================================
// UPCOMING CALENDAR
// ========================================

document
    .getElementById(
        "upcoming-calendar-prev"
    )
    ?.addEventListener(
        "click",
        () => {

            upcomingCalendarMonth--;


            if (
                upcomingCalendarMonth < 0
            ) {

                upcomingCalendarMonth =
                    11;

                upcomingCalendarYear--;

            }


            closeOpenClientVisitReport();


            selectedUpcomingDate =
                null;


            renderUpcomingCalendar();

            renderSelectedUpcomingServices();

        }
    );


document
    .getElementById(
        "upcoming-calendar-next"
    )
    ?.addEventListener(
        "click",
        () => {

            upcomingCalendarMonth++;


            if (
                upcomingCalendarMonth > 11
            ) {

                upcomingCalendarMonth =
                    0;

                upcomingCalendarYear++;

            }


            closeOpenClientVisitReport();


            selectedUpcomingDate =
                null;


            renderUpcomingCalendar();

            renderSelectedUpcomingServices();

        }
    );


function renderUpcomingCalendar() {

    const grid =
        document.getElementById(
            "upcoming-calendar-grid"
        );


    const label =
        document.getElementById(
            "upcoming-calendar-month-label"
        );


    if (
        !grid ||
        !label
    ) {

        return;

    }


    label.textContent =
        new Date(
            upcomingCalendarYear,
            upcomingCalendarMonth,
            1
        )
            .toLocaleDateString(
                "en-US",
                {
                    month:
                        "long",

                    year:
                        "numeric"
                }
            );


    grid.innerHTML =
        "";


    const firstDay =
        new Date(
            upcomingCalendarYear,
            upcomingCalendarMonth,
            1
        );


    let blanks =
        firstDay.getDay();


    if (
        blanks < 0
    ) {

        blanks =
            6;

    }


    for (
        let i = 0;
        i < blanks;
        i++
    ) {

        const blank =
            document.createElement(
                "div"
            );


        blank.className =
            "upcoming-calendar-empty";


        grid.appendChild(
            blank
        );

    }


    const days =
        new Date(
            upcomingCalendarYear,
            upcomingCalendarMonth + 1,
            0
        ).getDate();


    const today =
        getLocalDateString();


    for (
        let day = 1;
        day <= days;
        day++
    ) {

        const date =
            makeDateString(
                upcomingCalendarYear,
                upcomingCalendarMonth,
                day
            );


        // ========================================
        // VISITS FOR THIS DATE
        // ========================================

        const visitsForDate =
            getClientBoardingCalendarEntries().filter(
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
                            date &&
                        status !==
                            "cancelled"
                    );

                }
            );


        const serviceCount =
            visitsForDate.length;


        // ========================================
        // COMPLETED DATE
        // ========================================

        const completedDate =
            date <= today &&
            serviceCount > 0 &&
            visitsForDate.every(
                visit => {

                    if (isClientBoardingService(visit)) return isClientCalendarVisitComplete(visit);

                    const status =
                        String(
                            visit.status ||
                            ""
                        )
                            .trim()
                            .toLowerCase();


                    return (
                        status ===
                            "completed" ||
                        Boolean(
                            visit.completed_at
                        )
                    );

                }
            );


        const button =
            document.createElement(
                "button"
            );


        button.type =
            "button";


        button.className =
            "upcoming-calendar-day";


        if (
            serviceCount
        ) {

            button.classList.add(
                "upcoming-calendar-booked"
            );

        }


        if (
            completedDate
        ) {

            button.classList.add(
                "upcoming-calendar-completed"
            );

        }


        if (
            date ===
            today
        ) {

            button.classList.add(
                "upcoming-calendar-today"
            );

        }


        if (
            date ===
            selectedUpcomingDate
        ) {

            button.classList.add(
                "upcoming-calendar-selected"
            );

        }


        button.innerHTML =
            `
                <span class="upcoming-day-number">
                    ${day}
                </span>

                ${
                    serviceCount
                        ? `
                            <span
                                class="
                                    upcoming-service-count
                                    ${
                                        completedDate
                                            ? "upcoming-service-count-completed"
                                            : ""
                                    }
                                "
                            >
                                ${serviceCount}
                            </span>
                        `
                        : ""
                }
            `;


        button.addEventListener(
            "click",
            () => {

                closeOpenClientVisitReport();


                selectedUpcomingDate =
                    date;


                renderUpcomingCalendar();

                renderSelectedUpcomingServices();

            }
        );


        grid.appendChild(
            button
        );

    }

}

// ========================================
// UPCOMING DETAILS
// ========================================

function getPetsForVisit(
    visit
) {

    const relationships =
        currentVisitPets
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
        relationships
            .map(
                relation =>
                    currentPets.find(
                        pet =>
                            Number(pet.id) ===
                            Number(
                                relation.pet_id
                            )
                    )
            )
            .filter(Boolean);


    if (
        pets.length === 0 &&
        visit.pet_id
    ) {

        const fallback =
            currentPets.find(
                pet =>
                    Number(pet.id) ===
                    Number(
                        visit.pet_id
                    )
            );


        return fallback
            ? [fallback]
            : [];

    }


    return pets;

}


function renderSelectedUpcomingServices() {
    if (window.PawsLiveSync?.deferVisible('.client-cancellation-modal, .client-report-lightbox-visible', 'visits')) return;


    const heading =
        document.getElementById(
            "selected-upcoming-date"
        );


    const container =
        document.getElementById(
            "selected-upcoming-services"
        );


    if (!selectedUpcomingDate) {

        heading.textContent =
            "Select a date";


        container.innerHTML =
            `
                <p class="empty-upcoming-message">
                    Select a date on the calendar to view services.
                </p>
            `;

        return;

    }


    heading.textContent =
        formatLongDate(
            selectedUpcomingDate
        );


    const services =
        getClientBoardingCalendarEntries()
            .filter(
                visit =>
                    visit.visit_date ===
                        selectedUpcomingDate &&
                    String(
                        visit.status || ""
                    ).toLowerCase() !==
                        "cancelled"
            )
            .sort(
                compareClientVisits
            );


    if (
        services.length === 0
    ) {

        container.innerHTML =
            `
                <p class="empty-upcoming-message">
                    No services scheduled for this date.
                </p>
            `;

        return;

    }


    container.innerHTML =
        services
            .map(
                visit => {

                    if (isClientBoardingService(visit)) return buildClientBoardingServiceCard(visit);

                    const pets =
                        getPetsForVisit(
                            visit
                        );


                    const chips =
                        pets.length
                            ? pets
                                .map(
                                    pet => `
                                        <span class="service-pet-chip">
                                            ${escapeHtml(pet.name)}
                                        </span>
                                    `
                                )
                                .join("")
                            : `
                                <span class="service-pet-chip service-pet-chip-missing">
                                    Pet not assigned
                                </span>
                            `;


                    const progress =
                        getClientVisitProgressInfo(
                            visit
                        );


                    const cardStateClass =
                        progress.state ===
                        "completed"
                            ? "upcoming-service-card-completed"
                            : progress.state ===
                                "checked_in"
                                ? "upcoming-service-card-in-progress"
                                : "";


                    const canCancel =
                        progress.state !==
                            "completed" &&
                        progress.state !==
                            "checked_in";


                    return `
                        <div class="upcoming-service-card ${cardStateClass} ${(typeof pisKindClass === "function" ? pisKindClass(visit) : "")}">

                            ${buildClientVisitProgressIcon(
                                progress
                            )}

                            <div class="upcoming-service-card-header">

                                <div class="pis-card-head">${(typeof pisKindIconHtml === "function" ? pisKindIconHtml(visit) : "")}<strong>
                                    ${escapeHtml(
                                        typeof pisShortServiceName === "function"
                                            ? pisShortServiceName(visit)
                                            : (visit.service_name || visit.service_type || "Service")
                                    )}
                                </strong></div>

                                <span class="service-status">
                                    ${escapeHtml(
                                        getClientVisitStatusLabel(
                                            visit,
                                            progress
                                        )
                                    )}
                                </span>

                            </div>


                            <div class="upcoming-service-pets">

                                <span class="upcoming-service-pets-label">
                                    ${
                                        pets.length === 1
                                            ? "PET"
                                            : "PETS"
                                    }
                                </span>

                                <div class="service-pet-chips">
                                    ${chips}
                                </div>

                            </div>


                            ${
                                visit.time_window
                                    ? `
                                        <div class="upcoming-service-row">

                                            <span>
                                                Time
                                            </span>

                                            <strong>
                                                ${escapeHtml(
                                                    visit.time_window
                                                )}
                                            </strong>

                                        </div>
                                    `
                                    : ""
                            }


                            <div class="upcoming-service-row">

                                <span>
                                    Price
                                </span>

                                <strong>
                                    $${Number(
                                        visit.price || 0
                                    ).toFixed(2)}
                                </strong>

                            </div>


                            <div class="upcoming-service-row">

                                <span>
                                    Payment
                                </span>

                                <strong>
                                    ${escapeHtml(
                                        formatStatus(
                                            visit.payment_status
                                        )
                                    )}
                                </strong>

                            </div>


                            ${buildClientVisitProgressSection(
                                visit,
                                progress
                            )}

                            ${typeof buildClientSitUpdatesSection === "function"
                                ? buildClientSitUpdatesSection(visit, progress)
                                : ""}


                            ${
                                canCancel
                                    ? `
                                        <div class="upcoming-service-actions">

                                            <button
                                                type="button"
                                                class="client-cancel-service-button"
                                                data-client-cancel-visit="${Number(
                                                    visit.id
                                                )}"
                                            >
                                                Cancel Service
                                            </button>

                                        </div>
                                    `
                                    : ""
                            }

                        </div>
                    `;

                }
            )
            .join("");

}

// ========================================
// CLIENT SERVICE SORTING
// ========================================

function compareClientVisits(
    a,
    b
) {

    const timeA =
        getClientTimeWindowSortMinutes(
            a.time_window
        );


    const timeB =
        getClientTimeWindowSortMinutes(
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
        Number(a.id) -
        Number(b.id)
    );

}


// ========================================
// CLIENT TIME WINDOW SORT
// ========================================

function getClientTimeWindowSortMinutes(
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
// CLIENT VISIT PROGRESS
// ========================================

function getClientVisitProgressInfo(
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
                getClientVisitDurationMinutes(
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
// CLIENT-FACING STATUS LABEL
// ========================================

function getClientVisitStatusLabel(
    visit,
    progress
) {

    // ========================================
    // COMPLETED VISIT
    // ========================================

    if (
        progress.state ===
        "completed"
    ) {

        return "Complete";

    }


    // ========================================
    // VISIT CURRENTLY IN PROGRESS
    // ========================================

    if (
        progress.state ===
        "checked_in"
    ) {

        return "In Progress";

    }


    // ========================================
    // PAID VISIT = BOOKED
    // ========================================

    if (
        String(
            visit.payment_status ||
            ""
        )
            .trim()
            .toLowerCase() ===
        "paid"
    ) {

        return "Booked";

    }


    // ========================================
    // FALLBACK STATUS
    // ========================================

    return formatStatus(
        visit.status
    );

}

// ========================================
// CLIENT VISIT STATUS ICON
// ========================================

function buildClientVisitProgressIcon(
    progress
) {

    if (
        progress.state ===
        "completed"
    ) {

        return `
            <div
                class="client-visit-progress-icon client-visit-progress-complete"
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
                class="client-visit-progress-icon client-visit-progress-active"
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
// CLIENT VISIT PROGRESS MESSAGE
// ========================================

function buildClientVisitProgressSection(
    visit,
    progress
) {


    if (
        progress.state ===
        "completed"
    ) {


        const checkedIn =
            formatClientVisitTimestamp(
                progress.checkedInAt
            );


        const completed =
            formatClientVisitTimestamp(
                progress.completedAt
            );


        const durationText =
            progress.minutes !==
            null

                ? `${progress.minutes} ${
                    progress.minutes ===
                    1

                        ? "minute"

                        : "minutes"
                }`

                : "";


        return `

            <div class="client-visit-progress client-visit-progress-finished">


                <div class="client-visit-progress-heading">

                    <span class="client-visit-inline-check">
                        ✓
                    </span>

                    <strong>
                        Visit Complete
                    </strong>

                </div>


                ${
                    checkedIn &&
                    completed

                        ? `

                            <p>

                                ${escapeHtml(
                                    checkedIn
                                )}
                                –
                                ${escapeHtml(
                                    completed
                                )}

                                ${
                                    durationText

                                        ? ` • ${escapeHtml(
                                            durationText
                                        )}`

                                        : ""
                                }

                            </p>

                        `

                        : durationText

                            ? `

                                <p>

                                    Total Visit Time:
                                    ${escapeHtml(
                                        durationText
                                    )}

                                </p>

                            `

                            : ""
                }


                <div class="client-visit-report-actions">

                    <button
                        type="button"
                        class="client-view-visit-report-button"
                        data-client-visit-report-open="${visit.id}"
                    >
                        View Visit Report
                    </button>

                </div>


            </div>


            <div
                id="client-visit-report-${visit.id}"
                class="client-visit-report-mount"
            ></div>

        `;

    }


    if (
        progress.state ===
        "checked_in"
    ) {
    
    
        const checkedIn =
            formatClientVisitTimestamp(
                progress.checkedInAt
            );
    
    
        const liveWalk =
            currentClientLiveWalks.get(
                Number(
                    visit.id
                )
            ) ||
            null;
    
    
        // ========================================
        // LIVE WALK IN PROGRESS
        // ========================================
    
        if (
            liveWalk
        ) {
    
            const startedAt =
                new Date(
                    liveWalk.started_at
                );
    
    
            const elapsedMilliseconds =
                Date.now() -
                startedAt.getTime();
    
    
            const elapsedMinutes =
                Number.isFinite(
                    elapsedMilliseconds
                ) &&
                elapsedMilliseconds >
                    0
    
                    ? Math.floor(
                        elapsedMilliseconds /
                        60000
                    )
    
                    : 0;
    
    
            const distanceMeters =
                Number(
                    liveWalk.distance_meters ||
                    0
                );
    
    
            const distanceMiles =
                (
                    distanceMeters /
                    1609.344
                ).toFixed(
                    2
                );
    
    
            return `
    
                <div class="client-visit-progress client-visit-progress-live">
    
    
                    <div class="client-visit-progress-heading">
    
                        <span class="client-visit-live-dot"></span>
    
                        <strong>
                            Walk In Progress
                        </strong>
    
                    </div>
    
    
                    <p
                        class="client-live-walk-summary"
                        data-live-walk-started-at="${escapeHtml(
                            liveWalk.started_at ||
                            ""
                        )}"
                        data-live-walk-distance-meters="${distanceMeters}"
                    >
    
                        ${elapsedMinutes}
                        ${
                            elapsedMinutes ===
                            1
    
                                ? "minute"
    
                                : "minutes"
                        }
                        ·
                        ${distanceMiles} mi
    
                    </p>
    
    
                </div>
    
            `;
    
        }
    
    
        // ========================================
        // VISIT CHECKED IN / NO WALK YET
        // ========================================
    
        return `
    
            <div class="client-visit-progress client-visit-progress-live">
    
    
                <div class="client-visit-progress-heading">
    
                    <span class="client-visit-live-dot"></span>
    
                    <strong>
                        Visit In Progress
                    </strong>
    
                </div>
    
    
                <p>
    
                    Your pet care provider checked in${
    
                        checkedIn
    
                            ? ` at ${escapeHtml(
                                checkedIn
                            )}`
    
                            : ""
    
                    }.
    
                </p>
    
    
            </div>
    
        `;
    
    }


    return "";

}

// ========================================
// CLIENT SERVICE ACTIONS
// ========================================

document
    .getElementById(
        "selected-upcoming-services"
    )
    ?.addEventListener(
        "click",
        async event => {


            // ========================================
            // CANCEL SERVICE
            // ========================================

            const cancelButton =
                event.target.closest(
                    "[data-client-cancel-visit]"
                );

            if (cancelButton) {

                const visitId =
                    Number(
                        cancelButton.dataset.clientCancelVisit
                    );

                if (!visitId) {
                    return;
                }

                const visit =
                    currentVisits.find(
                        item =>
                            Number(item.id) === visitId
                    );

                if (!visit) {
                    return;
                }

                const serviceType =
                    String(visit.service_type || "")
                        .trim()
                        .toLowerCase();

                const isMeetGreet =
                    serviceType === "meet_greet" ||
                    serviceType === "meet & greet";

                if (isMeetGreet) {

                    openClientMeetGreetCancellationModal(
                        visit
                    );

                } else {

                    openClientCancellationModal(
                        visit
                    );

                }

                return;

            }



            // ========================================
            // REPORT IMAGE
            // ========================================

            const reportImageButton =
                event.target.closest(
                    "[data-client-report-image]"
                );


            if (
                reportImageButton
            ) {


                const imageUrl =
                    reportImageButton.dataset
                        .clientReportImage;


                if (
                    imageUrl
                ) {

                    openClientReportLightbox(
                        imageUrl
                    );

                }


                return;

            }


            // ========================================
            // VISIT REPORT
            // ========================================

            const button =
                event.target.closest(
                    "[data-client-visit-report-open]"
                );


            if (
                !button
            ) {
                return;
            }


            const visitId =
                Number(
                    button.dataset
                        .clientVisitReportOpen
                );


            if (
                !visitId
            ) {
                return;
            }


            await toggleClientVisitReport(
                visitId,
                button
            );

        }
    );

// ========================================
// MEET & GREET CANCELLATION MODAL
// ========================================

function openClientMeetGreetCancellationModal(visit) {

    const existing =
        document.getElementById(
            "client-cancellation-modal"
        );

    if (existing?.dataset.processing === "true") {
        return;
    }

    closeClientCancellationModal();

    const previousFocus =
        document.activeElement;

    const overlay =
        document.createElement("div");

    overlay.id =
        "client-cancellation-modal";

    overlay.className =
        "client-cancellation-modal";

    let busy = false;

    overlay.innerHTML = `
        <div
            class="client-cancellation-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-cancellation-title"
            aria-describedby="client-cancellation-message"
        >
            <div class="client-cancellation-header">
                <div>
                    <span class="client-cancellation-eyebrow">
                        Cancellation
                    </span>

                    <h3 id="client-cancellation-title">
                        Cancel this service?
                    </h3>
                </div>

                <button
                    type="button"
                    class="client-cancellation-close"
                    data-client-cancellation-close
                    aria-label="Close cancellation window"
                >×</button>
            </div>

            <div class="client-cancellation-service">
                <strong>
                    ${escapeHtml(
                        visit.service_name || "Meet & Greet"
                    )}
                </strong>

                <span>
                    ${escapeHtml(
                        formatLongDate(visit.visit_date)
                    )}
                </span>

                ${
                    visit.time_window
                        ? `<span>${escapeHtml(
                            visit.time_window
                        )}</span>`
                        : ""
                }
            </div>

            <p
                id="client-cancellation-message"
                class="client-cancellation-note"
                role="status"
                aria-live="polite"
            >
                Are you sure you want to cancel your
                Meet & Greet? There is no cancellation fee.
            </p>

            <div class="client-cancellation-actions">
                <button
                    type="button"
                    class="secondary-button"
                    data-client-cancellation-close
                >
                    Keep Service
                </button>

                <button
                    type="button"
                    class="client-cancellation-confirm"
                    data-client-cancellation-confirm
                >
                    Confirm Cancellation
                </button>
            </div>
        </div>
    `;

    function closeModal() {

        if (busy) {
            return;
        }

        closeClientCancellationModal();

        if (previousFocus?.isConnected) {
            previousFocus.focus();
        }

    }

    overlay.addEventListener(
        "keydown",
        event => {

            if (event.key === "Escape") {
                event.preventDefault();
                closeModal();
                return;
            }

            if (event.key !== "Tab") {
                return;
            }

            const buttons = [
                ...overlay.querySelectorAll(
                    "button:not([disabled])"
                )
            ];

            const first = buttons[0];
            const last = buttons[buttons.length - 1];

            if (!first) {
                event.preventDefault();
                return;
            }

            if (
                event.shiftKey &&
                document.activeElement === first
            ) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                document.activeElement === last
            ) {
                event.preventDefault();
                first.focus();
            }

        }
    );

    overlay.addEventListener(
        "click",
        async event => {

            if (busy) {
                return;
            }

            if (
                event.target === overlay ||
                event.target.closest(
                    "[data-client-cancellation-close]"
                )
            ) {
                closeModal();
                return;
            }

            const button =
                event.target.closest(
                    "[data-client-cancellation-confirm]"
                );

            if (!button || button.disabled) {
                return;
            }

            busy = true;

            overlay.dataset.processing =
                "true";

            overlay.querySelectorAll("button")
                .forEach(item => {
                    item.disabled = true;
                });

            button.textContent =
                "Cancelling...";

            const message =
                overlay.querySelector(
                    "#client-cancellation-message"
                );

            message.textContent =
                "Processing your cancellation...";

            // ========================================
            // CANCEL FREE APPOINTMENT
            // ========================================

            try {

                const { data, error } =
                    await supabaseClient.rpc(
                        "cancel_my_meet_greet",
                        {
                            p_visit_id:
                                Number(visit.id)
                        }
                    );

                if (error) {
                    throw error;
                }

                if (
                    Number(data) !== Number(visit.id)
                ) {
                    throw new Error(
                        "We couldn't verify the cancellation. Refresh the calendar to check its status."
                    );
                }

            } catch (error) {

                console.error(
                    "Meet & Greet cancellation error:",
                    error
                );

                busy = false;

                overlay.dataset.processing =
                    "false";

                overlay.querySelectorAll("button")
                    .forEach(item => {
                        item.disabled = false;
                    });

                button.textContent =
                    "Confirm Cancellation";

                message.textContent = window.PisFormErrors ? PisFormErrors.serverText(error, "We couldn't cancel the appointment. Please try again.") : "We couldn't cancel the appointment. Please try again.";

                return;

            }

            // ========================================
            // UPDATE LOCAL APPOINTMENT
            // ========================================

            currentVisits =
                currentVisits.map(
                    item =>
                        Number(item.id) === Number(visit.id)
                            ? {
                                ...item,
                                status: "cancelled",
                                cancelled_at:
                                    new Date().toISOString(),
                                cancellation_reason:
                                    "Client cancelled Meet & Greet",
                                refund_status:
                                    "not_required"
                            }
                            : item
                );

            busy = false;

            overlay.dataset.processing =
                "false";

            closeModal();

            // ========================================
            // REFRESH CALENDAR AND HOME
            // ========================================

            try {

                renderUpcomingCalendar();

                renderSelectedUpcomingServices();

                await renderMobileHomeDashboard();

            } catch (error) {

                console.error(
                    "Appointment cancelled, but display refresh failed:",
                    error
                );

                (window.pisNotice ? window.pisNotice("Your Meet & Greet was cancelled. Refresh the page to update your calendar.", "success") : (window.pisNotice || window.alert)("Your Meet & Greet was cancelled. Refresh the page to update your calendar."));

            }

        }
    );

    document.body.appendChild(
        overlay
    );

    document.body.classList.add(
        "client-modal-open"
    );

    overlay.querySelector(
        ".client-cancellation-actions [data-client-cancellation-close]"
    )?.focus();

}

// ========================================
// CLIENT CANCELLATION MODAL
// ========================================

async function openClientCancellationModal(visit) {
    const existing = document.getElementById("client-cancellation-modal");
    if (existing?.dataset.processing === "true") return;
    closeClientCancellationModal();

    const previousFocus = document.activeElement;
    const overlay = document.createElement("div");
    overlay.id = "client-cancellation-modal";
    overlay.className = "client-cancellation-modal";

    let preview = null;
    let busy = false;
    let requestNumber = 0;

    const money = value => Number(value || 0).toLocaleString("en-US", {
        style: "currency",
        currency: "USD"
    });

    function closeModal() {
        if (busy) return;
        closeClientCancellationModal();
        if (previousFocus?.isConnected) previousFocus.focus();
    }

    function priceRow(label, value) {
        return `<div class="client-cancellation-price">
            <span>${escapeHtml(label)}</span>
            <strong>${escapeHtml(value)}</strong>
        </div>`;
    }

    function renderPreview(errorMessage = "") {
        const adjustment = Number(preview?.weekly_adjustment || 0);
        const carry = Number(preview?.carry_before || 0);
        const percent = Number(preview?.credit_percent || 0);
        let explanation = "Loading your cancellation credit...";

        if (errorMessage) {
            explanation = errorMessage;
        } else if (preview) {
            explanation = percent === 100
                ? "At least 24 hours' notice: 100% of the adjusted refundable amount becomes account credit."
                : "Less than 24 hours' notice: 50% of the adjusted refundable amount becomes account credit.";

            if (preview.discount_removed) {
                explanation += " This cancellation leaves fewer than 5 service days in this booking week, so the remaining services return to their original rates.";
            } else if (adjustment < 0) {
                explanation += " The weekly discount was already removed, so this visit is now valued at its original rate for cancellation.";
            }
            if (Number(preview.carry_after) > 0) {
                explanation += " The discount adjustment uses up this cancellation's value. No additional payment is taken; any remaining adjustment is applied to later cancellations in this booking week.";
            }
        }

        overlay.innerHTML = `
            <div class="client-cancellation-dialog"
                role="dialog" aria-modal="true"
                aria-labelledby="client-cancellation-title"
                aria-describedby="client-cancellation-message">
                <div class="client-cancellation-header">
                    <div>
                        <span class="client-cancellation-eyebrow">Cancellation</span>
                        <h3 id="client-cancellation-title">Cancel this service?</h3>
                    </div>
                    <button type="button" class="client-cancellation-close"
                        data-client-cancellation-close aria-label="Close cancellation window">×</button>
                </div>

                <div class="client-cancellation-service">
                    <strong>${escapeHtml(visit.service_name || visit.service_type || "Service")}</strong>
                    <span>${escapeHtml(formatLongDate(visit.visit_date))}</span>
                    ${visit.time_window ? `<span>${escapeHtml(visit.time_window)}</span>` : ""}
                </div>

                <div class="client-cancellation-policy">
                    <strong>Cancellation Policy</strong>
                    <p>Cancel at least 24 hours before your service to receive
                        100% of the refundable amount as account credit.
                        With less than 24 hours' notice, you receive 50%.</p>
                    <p>For bookings with a weekly discount, we first recalculate
                        the remaining services. The ${preview ? escapeHtml(String(Number(preview.weekly_discount_percent ?? 12))) + "% " : ""}weekly discount requires at least
5 distinct service days within any 7 days in a row.
                        The cancellation percentage is applied after this adjustment.</p>
                </div>

                ${preview ? `
                    ${priceRow("Original paid service price", money(preview.original_price))}
                    ${adjustment > 0 ? priceRow("Weekly discount adjustment", "−" + money(adjustment)) : ""}
                    ${adjustment < 0 ? priceRow("Restored original-rate value", "+" + money(-adjustment)) : ""}
                    ${carry > 0 ? priceRow("Remaining earlier discount adjustment", "−" + money(carry)) : ""}
                    ${priceRow("Refundable amount before timing policy", money(preview.refundable_amount))}
                    ${percent === 50 ? priceRow("Late cancellation deduction (50%)", "−" + money(preview.late_cancellation_retained)) : ""}
                    ${priceRow("Account credit you will receive", money(preview.credit_amount))}
                ` : ""}

                <p id="client-cancellation-message" class="client-cancellation-note"
                    role="status" aria-live="polite">${escapeHtml(explanation)}</p>

                <div class="client-cancellation-actions">
                    <button type="button" class="secondary-button"
                        data-client-cancellation-close>Keep Service</button>
                    ${errorMessage ? `
                        <button type="button" class="client-cancellation-confirm"
                            data-client-cancellation-retry>Retry Preview</button>
                    ` : `
                        <button type="button" class="client-cancellation-confirm"
                            data-client-cancellation-confirm ${preview ? "" : "disabled"}>
                            ${preview ? "Confirm Cancellation" : "Loading..."}
                        </button>
                    `}
                </div>
            </div>`;
    }

    async function loadPreview() {
        const request = ++requestNumber;
        preview = null;
        renderPreview();
        try {
            const { data, error } = await supabaseClient.rpc(
                "preview_my_visit_cancellation_v2",
                { p_visit_id: Number(visit.id) }
            );
            if (error) throw error;
            const result = Array.isArray(data) ? data[0] : data;
            if (!result?.quote_token || !Number.isFinite(Number(result.credit_amount))) {
                throw new Error("We couldn't verify the cancellation credit. Please retry.");
            }
            if (!overlay.isConnected || request !== requestNumber) return;
            preview = result;
            renderPreview();
        } catch (error) {
            console.error("Cancellation preview error:", error);
            if (!overlay.isConnected || request !== requestNumber) return;
            renderPreview(window.PisFormErrors ? PisFormErrors.serverText(error, "We couldn't load your cancellation credit. Please retry.") : "We couldn't load your cancellation credit. Please retry.");
        }
        if (overlay.isConnected) {
            overlay.querySelector(".client-cancellation-actions [data-client-cancellation-close]")?.focus();
        }
    }

    overlay.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            event.preventDefault();
            closeModal();
        }
        if (event.key === "Tab") {
            const buttons = [...overlay.querySelectorAll("button:not([disabled])")];
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (!first) { event.preventDefault(); return; }
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault(); last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault(); first.focus();
            }
        }
    });

    overlay.addEventListener("click", async event => {
        if (busy) return;
        if (event.target === overlay || event.target.closest("[data-client-cancellation-close]")) {
            closeModal();
            return;
        }
        if (event.target.closest("[data-client-cancellation-retry]")) {
            await loadPreview();
            return;
        }
        const button = event.target.closest("[data-client-cancellation-confirm]");
        if (!button || button.disabled || !preview) return;

        busy = true;
        overlay.dataset.processing = "true";
        overlay.querySelectorAll("button").forEach(item => { item.disabled = true; });
        button.textContent = "Cancelling...";
        const message = overlay.querySelector("#client-cancellation-message");
        message.textContent = "Processing your cancellation...";

        let result;
        try {
            const { data, error } = await supabaseClient.rpc(
                "confirm_my_visit_cancellation_v2",
                { p_visit_id: Number(visit.id), p_quote_token: preview.quote_token }
            );
            if (error) throw error;
            result = Array.isArray(data) ? data[0] : data;
            if (!result) throw new Error("Cancellation result was not returned. Refresh your services to check the status.");
        } catch (error) {
            console.error("Service cancellation error:", error);
            busy = false;
            overlay.dataset.processing = "false";

            if (error?.message?.includes("CANCELLATION_QUOTE_CHANGED")) {
                await loadPreview();
                if (preview && overlay.isConnected) {
                    const note = overlay.querySelector("#client-cancellation-message");
                    note.textContent = "Your cancellation amount changed. Review the updated credit above, then confirm again. " + note.textContent;
                }
            } else {
                preview = null;
                renderPreview(window.PisFormErrors ? PisFormErrors.serverText(error, "We couldn't confirm the cancellation. Retry the preview to check its current status.") : "We couldn't confirm the cancellation. Retry the preview to check its current status.");
            }
            return;
        }

        currentVisits = currentVisits.map(item => Number(item.id) === Number(visit.id)
            ? {
                ...item,
                status: "cancelled",
                refund_status: "not_required",
                cancellation_reason: Number(result.credit_percent) === 100
                    ? "Client cancelled 24 or more hours before scheduled service"
                    : "Client cancelled less than 24 hours before scheduled service"
            }
            : item
        );

        busy = false;
        overlay.dataset.processing = "false";
        closeModal();
        // The cancellation has succeeded. A refresh error must not invite another cancellation.
        try {
            renderUpcomingCalendar();
            renderSelectedUpcomingServices();
            await renderAccountCredit();
        } catch (error) {
            console.error("Service cancelled, but the display could not refresh:", error);
            (window.pisNotice ? window.pisNotice("Your service was cancelled and the account credit was saved. Refresh the page to update your services.", "success") : (window.pisNotice || window.alert)("Your service was cancelled and the account credit was saved. Refresh the page to update your services."));
        }
    });

    renderPreview();
    document.body.appendChild(overlay);
    document.body.classList.add("client-modal-open");
    overlay.querySelector(".client-cancellation-actions [data-client-cancellation-close]")?.focus();
    await loadPreview();
}

// ========================================
// CLOSE CLIENT CANCELLATION MODAL
// ========================================

function closeClientCancellationModal() {

    document
        .getElementById(
            "client-cancellation-modal"
        )
        ?.remove();


    document.body.classList.remove(
        "client-modal-open"
    );

}


// ========================================
// CLIENT VISIT REPORT LIGHTBOX
// ========================================

function closeClientCancellationModal() {

    document
        .getElementById(
            "client-cancellation-modal"
        )
        ?.remove();


    document.body.classList.remove(
        "client-modal-open"
    );

}


// ========================================
// CLIENT VISIT REPORT LIGHTBOX
// ========================================
function openClientReportLightbox(
    imageUrl
) {


    if (
        !imageUrl
    ) {

        return;

    }


    closeClientReportLightbox();


    const lightbox =
        document.createElement(
            "div"
        );


    lightbox.className =
        "client-report-lightbox";


    lightbox.setAttribute(
        "role",
        "dialog"
    );


    lightbox.setAttribute(
        "aria-modal",
        "true"
    );


    lightbox.setAttribute(
        "aria-label",
        "Photo viewer"
    );


    lightbox.innerHTML =
        `

            <div class="client-report-lightbox-frame">


                <button
                    type="button"
                    class="client-report-lightbox-close"
                    aria-label="Close photo"
                    data-client-report-lightbox-close
                >
                    ×
                </button>


                <img
                    src="${escapeHtml(
                        imageUrl
                    )}"
                    alt="Visit photo preview"
                    class="client-report-lightbox-image"
                >


            </div>

        `;


    document.body.appendChild(
        lightbox
    );


    document.body.classList.add(
        "client-report-lightbox-open"
    );


    requestAnimationFrame(
        () => {

            lightbox.classList.add(
                "client-report-lightbox-visible"
            );

        }
    );


    const closeButton =
        lightbox.querySelector(
            "[data-client-report-lightbox-close]"
        );


    closeButton
        ?.addEventListener(
            "click",
            closeClientReportLightbox
        );


    lightbox.addEventListener(
        "click",
        event => {


            if (
                event.target ===
                lightbox
            ) {

                closeClientReportLightbox();

            }

        }
    );


    closeButton
        ?.focus();

}


// ========================================
// CLOSE CLIENT VISIT REPORT LIGHTBOX
// ========================================

function closeClientReportLightbox() {


    const lightbox =
        document.querySelector(
            ".client-report-lightbox"
        );


    if (
        !lightbox
    ) {

        document.body.classList.remove(
            "client-report-lightbox-open"
        );

        return;

    }


    lightbox.classList.remove(
        "client-report-lightbox-visible"
    );


    document.body.classList.remove(
        "client-report-lightbox-open"
    );


    window.setTimeout(
        () => {


            if (
                lightbox.isConnected
            ) {

                lightbox.remove();

            }


        },
        180
    );

}


// ========================================
// CLIENT VISIT REPORT LIGHTBOX KEYBOARD
// ========================================

document.addEventListener(
    "keydown",
    event => {


        if (
            event.key !==
            "Escape"
        ) {

            return;

        }


        const lightbox =
            document.querySelector(
                ".client-report-lightbox"
            );


        if (
            lightbox
        ) {

            closeClientReportLightbox();

        }

    }
);

// ========================================
// GET CLIENT VISIT REPORT MOUNT
// ========================================

function getClientVisitReportMount(
    visitId
) {


    const mobileMount =
        document.getElementById(
            `client-visit-report-${visitId}`
        );


    // ========================================
    // MOBILE / PWA
    // KEEP EXISTING SERVICE CARD REPORT
    // ========================================

    if (
        window.matchMedia(
            "(max-width: 700px)"
        ).matches
    ) {

        return mobileMount;

    }


    // ========================================
    // DESKTOP
    // USE FULL-WIDTH REPORT BELOW DASHBOARD GRID
    // ========================================

    const dashboardGrid =
        document.querySelector(
            ".client-dashboard-grid"
        );


    if (
        !dashboardGrid
    ) {

        return mobileMount;

    }


    let desktopMount =
        document.getElementById(
            "client-desktop-visit-report"
        );


    if (
        !desktopMount
    ) {

        desktopMount =
            document.createElement(
                "div"
            );


        desktopMount.id =
            "client-desktop-visit-report";


        desktopMount.className =
            "client-desktop-visit-report-mount";


        dashboardGrid.insertAdjacentElement(
            "afterend",
            desktopMount
        );

    }


    desktopMount.dataset.visitId =
        String(
            visitId
        );


    return desktopMount;

}


// ========================================
// TOGGLE CLIENT VISIT REPORT
// ========================================

// ========================================
// VISIT REPORT: EVERYTHING IT SHOWS, FETCHED QUICKLY
// ========================================
//
// The report, each pet's care, the photos with their links, and the walk with its route.
//   - The requests run side by side (they used to wait for one another, five in a row).
//   - A photo's small version is no longer downloaded before the report may appear; if it
//     turns out not to exist, the picture falls back to the full photo by itself.
//   - The result is kept for a while (photo links last an hour), so a report Home has
//     already looked up, or one opened a moment ago, shows straight away.
const clientVisitReportBundles = new Map();          // "user:visit" -> { at, bundle, pending }
const CLIENT_VISIT_REPORT_KEEP_MS = 45 * 60 * 1000;
const CLIENT_VISIT_REPORT_KEEP_MAX = 12;

async function signClientVisitReportPhoto(storagePath) {
    if (!storagePath) return null;
    try {
        const { data, error } = await supabaseClient.storage
            .from(VISIT_MEDIA_BUCKET)
            .createSignedUrl(storagePath, 3600);
        return error ? null : data?.signedUrl || null;
    } catch (error) {
        console.warn("Visit photo link error:", error);
        return null;
    }
}

async function fetchClientVisitReportBundle(visitId) {
    // the report, then each pet's care (which needs the report's id)
    const reportPart = supabaseClient
        .from("visit_reports")
        .select("id, visit_id, notes, fed, fresh_water, pee, poop, created_at, updated_at")
        .eq("visit_id", visitId)
        .maybeSingle()
        .then(async ({ data: report, error }) => {
            if (error) throw error;
            if (!report) return { report: null, petCareRows: [] };
            const care = await supabaseClient
                .from("visit_report_pet_care")
                .select("visit_report_id, pet_id, fed, fresh_water, pee, poop, created_at, updated_at")
                .eq("visit_report_id", report.id);
            if (care.error) throw care.error;
            return { report, petCareRows: care.data || [] };
        });
    // the photos, then a link for each one and for its small version
    const photoPart = supabaseClient
        .from("visit_photos")
        .select("id, visit_id, storage_path, photo_type, caption, sort_order, created_at")
        .eq("visit_id", visitId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })
        .then(async ({ data, error }) => {
            if (error) throw error;
            const rows = data || [];
            const media = await Promise.all(rows.map(async item => {
                const [signedUrl, thumbUrl] = await Promise.all([
                    signClientVisitReportPhoto(item.storage_path),
                    signClientVisitReportPhoto(getVisitPhotoThumbPath(item.storage_path))
                ]);
                return { ...item, signed_url: signedUrl, thumb_url: thumbUrl };
            }));
            return { rows, media };
        });
    // the finished walk, then its route
    const walkPart = supabaseClient
        .from("visit_walks")
        .select("id, visit_id, status, started_at, ended_at, duration_seconds, distance_meters")
        .eq("visit_id", visitId)
        .eq("status", "completed")
        .maybeSingle()
        .then(async ({ data: completedWalk, error }) => {
            if (error) throw error;
            if (!completedWalk) return { completedWalk: null, walkPoints: [] };
            const points = await supabaseClient
                .from("visit_walk_points")
                .select("sequence_number, latitude, longitude, recorded_at")
                .eq("walk_id", completedWalk.id)
                .order("sequence_number", { ascending: true });
            if (points.error) throw points.error;
            return { completedWalk, walkPoints: points.data || [] };
        });
    const [reportData, photoData, walkData] = await Promise.all([reportPart, photoPart, walkPart]);
    if (!reportData.report) return { report: null };
    return {
        report: reportData.report,
        petCareRows: reportData.petCareRows,
        media: photoData.media,
        completedWalk: walkData.completedWalk,
        walkPoints: walkData.walkPoints,
        // what the report holds, without the photo links (those are new every time)
        signature: JSON.stringify([reportData.report, reportData.petCareRows, photoData.rows, walkData.completedWalk, walkData.walkPoints])
    };
}

function getClientVisitReportBundleKey(visitId) {
    return `${currentUser?.id || ""}:${Number(visitId)}`;
}

// The newest copy from the server. Anyone asking while it is on its way shares the same request.
function loadClientVisitReportBundle(visitId) {
    const key = getClientVisitReportBundleKey(visitId);
    const entry = clientVisitReportBundles.get(key);
    if (entry?.pending) return entry.pending;
    const pending = fetchClientVisitReportBundle(visitId).then(
        bundle => {
            clientVisitReportBundles.delete(key);
            clientVisitReportBundles.set(key, { at: Date.now(), bundle });
            while (clientVisitReportBundles.size > CLIENT_VISIT_REPORT_KEEP_MAX) {
                clientVisitReportBundles.delete(clientVisitReportBundles.keys().next().value);
            }
            return bundle;
        },
        error => {
            const now = clientVisitReportBundles.get(key);
            if (now?.pending === pending) {
                if (now.bundle) clientVisitReportBundles.set(key, { at: now.at, bundle: now.bundle });
                else clientVisitReportBundles.delete(key);
            }
            throw error;
        }
    );
    clientVisitReportBundles.set(key, { at: entry?.at || 0, bundle: entry?.bundle || null, pending });
    return pending;
}

// A copy that is still good to show (it has a report, and its photo links have not run out).
function peekClientVisitReportBundle(visitId) {
    const entry = clientVisitReportBundles.get(getClientVisitReportBundleKey(visitId));
    return entry?.bundle?.report && Date.now() - entry.at < CLIENT_VISIT_REPORT_KEEP_MS ? entry.bundle : null;
}

// Home calls this for the visit it is showing, so its report is ready before it is tapped.
window.prefetchClientVisitReport = function (visitId) {
    const id = Number(visitId);
    if (!currentUser?.id || !Number.isFinite(id) || peekClientVisitReportBundle(id)) return;
    loadClientVisitReportBundle(id).catch(error => console.warn("Visit report (ahead of time):", error));
};

// A photo's small version that won't load (older photos have none) becomes the full photo.
document.addEventListener("error", event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.dataset.fullSrc) return;
    const full = image.dataset.fullSrc;
    delete image.dataset.fullSrc;                    // one try only
    if (image.getAttribute("src") !== full) image.src = full;
}, true);

async function toggleClientVisitReport(
    visitId,
    button,
    options = {}
) {


    const mount = options.refresh
        ? (document.getElementById(`client-visit-report-${visitId}`) ||
            document.getElementById('client-desktop-visit-report'))
        : getClientVisitReportMount(visitId);
    const requestUserId = currentUser?.id;
    if (options.refresh && (!mount || !mount.getClientRects().length ||
        mount.closest('.csd-overlay[hidden]') || activeClientVisitReportId !== visitId)) return;


    if (
        !mount
    ) {

        return;

    }


    // ========================================
    // CLOSE CURRENT REPORT
    // ========================================

    if (
        !options.refresh &&
        activeClientVisitReportId ===
        visitId &&
        mount.innerHTML.trim()
    ) {


        mount.innerHTML =
            "";


        activeClientVisitReportId =
            null;


        button.textContent =
            "View Visit Report";


        return;

    }


    // ========================================
    // CLOSE ANY OTHER OPEN REPORT
    // ========================================

    if (!options.refresh) closeOpenClientVisitReport();


    activeClientVisitReportId =
        visitId;


    button.textContent =
        "Hide Visit Report";


    // Home may already have looked this report up, or it was open a moment ago:
    // show that straight away, then check for anything newer.
    const kept = options.refresh ? null : peekClientVisitReportBundle(visitId);
    const showBundle = bundle => {
        renderClientVisitReport(
            mount,
            bundle.report,
            bundle.petCareRows,
            bundle.media,
            bundle.completedWalk,
            bundle.walkPoints
        );
        mount.dataset.liveSignature = bundle.signature;
        if (bundle.completedWalk && bundle.walkPoints.length >= 2) {
            renderClientGoogleWalkRoute(visitId, bundle.walkPoints);
        }
    };
    // On a computer the report is brought into view when it first shows.
    const settleOnComputer = () => {
        if (!options.refresh && !window.matchMedia("(max-width: 700px)").matches) {
            mount.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    };

    if (kept) {
        showBundle(kept);
        settleOnComputer();
    } else if (!options.refresh) {
        mount.innerHTML =
            `

            <div class="client-visit-report-loading">

                Loading visit report...

            </div>

        `;
    }

    try {

        const bundle = await loadClientVisitReportBundle(visitId);

        if (!mount.isConnected || activeClientVisitReportId !== visitId || currentUser?.id !== requestUserId) return;

        // ========================================
        // REPORT NOT YET ADDED
        // ========================================

        if (!bundle.report) {
            mount.innerHTML =
                `

                    <div class="client-visit-report-empty">

                        <strong>
                            Visit Report
                        </strong>

                        <p>
                            A visit report has not been added yet.
                        </p>

                    </div>

                `;
            return;
        }

        // Nothing new since what is on screen.
        if ((options.refresh || kept) && mount.dataset.liveSignature === bundle.signature) return;

        showBundle(bundle);
        if (!kept) settleOnComputer();

    }
    catch (
        error
    ) {


        console.error(
            "Client visit report error:",
            error
        );


        if (options.refresh) throw error;

        // The report already on screen stays.
        if (kept) return;

        mount.innerHTML =
            `

                <div class="client-visit-report-error">

                    We couldn't load this visit report.

                </div>

            `;

    }

}


// ========================================
// CLOSE OPEN CLIENT VISIT REPORT
// ========================================

function closeOpenClientVisitReport() {


    if (
        !activeClientVisitReportId
    ) {

        return;

    }


    const visitId =
        activeClientVisitReportId;


    // ========================================
    // CLEAR MOBILE / SERVICE CARD REPORT
    // ========================================

    const mobileMount =
        document.getElementById(
            `client-visit-report-${visitId}`
        );


    if (
        mobileMount
    ) {

        mobileMount.innerHTML =
            "";

    }


    // ========================================
    // CLEAR DESKTOP FULL-WIDTH REPORT
    // ========================================

    const desktopMount =
        document.getElementById(
            "client-desktop-visit-report"
        );


    if (
        desktopMount
    ) {

        desktopMount.innerHTML =
            "";


        delete desktopMount.dataset
            .visitId;

    }


    // ========================================
    // RESET REPORT BUTTON
    // ========================================

    const oldButton =
        document.querySelector(
            `[data-client-visit-report-open="${visitId}"]`
        );


    if (
        oldButton
    ) {

        oldButton.textContent =
            "View Visit Report";

    }


    activeClientVisitReportId =
        null;

}

// ========================================
// RENDER CLIENT VISIT REPORT
// ========================================

function renderClientVisitReport(
    mount,
    report,
    petCareRows,
    media,
    completedWalk,
    walkPoints
) {


    const visitPhotos =
        media.filter(
            item =>
                item.photo_type ===
                "visit"
        );


    // ========================================
    // VISIT
    // ========================================

    const reportVisit =
        currentVisits.find(
            visit =>
                Number(
                    visit.id
                ) ===
                Number(
                    report.visit_id
                )
        ) ||
        null;


    const visitPets =
        reportVisit

            ? getPetsForVisit(
                reportVisit
            )

            : [];


    // ========================================
    // WALK SERVICE CHECK
    // ========================================

    const serviceType =
        String(
            reportVisit?.service_type ||
            ""
        )
            .trim()
            .toLowerCase();


    const serviceName =
        String(
            reportVisit?.service_name ||
            ""
        )
            .trim()
            .toLowerCase();


    const walkingService =
        (
            serviceType ===
                "dog_walking" ||

            serviceType ===
                "dog walking" ||

            (
                !serviceType &&
                (
                    serviceName.startsWith(
                        "dog walking"
                    ) ||

                    serviceName ===
                        "dog walk"
                )
            )
        );


    // ========================================
    // CARE UPDATE CHIP
    // ========================================

    function buildCareChip(
        label
    ) {


        return `
            <span class="client-visit-report-care-item">

                <span class="client-visit-report-care-check">
                    ✓
                </span>

                ${escapeHtml(
                    label
                )}

            </span>
        `;

    }


    // ========================================
    // BUILD CARE ITEMS
    // ========================================

    function buildPetCareItems(
        care
    ) {


        const items =
            [];


        if (
            care?.fed
        ) {

            items.push(
                "Fed"
            );

        }


        if (
            care?.fresh_water
        ) {

            items.push(
                "Fresh Water"
            );

        }


        if (
            care?.pee
        ) {

            items.push(
                "Pee"
            );

        }


        if (
            care?.poop
        ) {

            items.push(
                "Poop"
            );

        }


        return items;

    }


    // ========================================
    // PER-PET CARE UPDATES
    // ========================================

    let careHtml =
        "";


    if (
        Array.isArray(
            petCareRows
        ) &&
        petCareRows.length >
        0
    ) {


        careHtml =
            petCareRows
                .map(
                    care => {


                        const pet =
                            visitPets.find(
                                item =>
                                    Number(
                                        item.id
                                    ) ===
                                    Number(
                                        care.pet_id
                                    )
                            ) ||
                            currentPets.find(
                                item =>
                                    Number(
                                        item.id
                                    ) ===
                                    Number(
                                        care.pet_id
                                    )
                            ) ||
                            null;


                        const petName =
                            pet?.name ||
                            "Pet";


                        const careItems =
                            buildPetCareItems(
                                care
                            );


                        const careItemsHtml =
                            careItems.length

                                ? careItems
                                    .map(
                                        buildCareChip
                                    )
                                    .join(
                                        ""
                                    )

                                : `
                                    <span class="client-visit-report-muted">
                                        No care updates were marked.
                                    </span>
                                `;


                        return `
                            <div class="client-visit-report-pet-care-card">

                                <div class="client-visit-report-pet-care-header">

                                    <strong>
                                        ${escapeHtml(
                                            petName
                                        )}
                                    </strong>

                                    <span>
                                        Care Updates
                                    </span>

                                </div>


                                <div class="client-visit-report-care-grid">

                                    ${careItemsHtml}

                                </div>

                            </div>
                        `;

                    }
                )
                .join(
                    ""
                );

    } else {


        // ========================================
        // LEGACY REPORT FALLBACK
        // ========================================

        const legacyCareItems =
            buildPetCareItems(
                report
            );


        const legacyPetName =
            visitPets.length ===
            1

                ? visitPets[0].name

                : "Visit";


        const legacyCareItemsHtml =
            legacyCareItems.length

                ? legacyCareItems
                    .map(
                        buildCareChip
                    )
                    .join(
                        ""
                    )

                : `
                    <span class="client-visit-report-muted">
                        No care updates were marked.
                    </span>
                `;


        careHtml =
            `
                <div class="client-visit-report-pet-care-card">

                    <div class="client-visit-report-pet-care-header">

                        <strong>
                            ${escapeHtml(
                                legacyPetName
                            )}
                        </strong>

                        <span>
                            Care Updates
                        </span>

                    </div>


                    <div class="client-visit-report-care-grid">

                        ${legacyCareItemsHtml}

                    </div>

                </div>
            `;

    }


    // ========================================
    // VISIT PHOTOS
    // ========================================

    const photosHtml =
        visitPhotos.length

            ? visitPhotos
                .map(
                    photo => {


                        if (
                            !photo.signed_url
                        ) {

                            return "";

                        }


                        return `

                            <button
                                type="button"
                                class="client-visit-report-photo-button"
                                data-client-report-image="${escapeHtml(
                                    photo.signed_url
                                )}"
                            >

                                <img
                                    src="${escapeHtml(
                                        photo.thumb_url ||
                                        photo.signed_url
                                    )}"
                                    data-full-src="${escapeHtml(photo.signed_url)}"
                                    alt="Visit photo"
                                    class="client-visit-report-photo"
                                    loading="lazy"
                                >

                            </button>

                        `;

                    }
                )
                .join(
                    ""
                )

            : `

                <p class="client-visit-report-muted">
                    No visit photos were added.
                </p>

            `;


    // ========================================
    // NOTES
    // ========================================

    const notesHtml =
        report.notes

            ? `

                <p class="client-visit-report-notes">
                    ${formatMultilineText(
                        report.notes
                    )}
                </p>

            `

            : `

                <p class="client-visit-report-muted">
                    No additional notes were added.
                </p>

            `;


    // ========================================
    // WALK SUMMARY
    // ========================================

    let walkSummaryHtml =
        "";


    if (
        walkingService
    ) {


        walkSummaryHtml =
            `

                <div class="client-walk-summary-empty">

                    No walk was recorded for this visit.

                </div>

            `;


        if (
            completedWalk
        ) {


            const duration =
                formatClientWalkDuration(
                    completedWalk.duration_seconds
                );


            const distanceMiles =
                (
                    Number(
                        completedWalk.distance_meters ||
                        0
                    ) /
                    1609.344
                ).toFixed(
                    2
                );


            const startedAt =
                formatClientVisitTimestamp(
                    completedWalk.started_at
                );


            const finishedAt =
                formatClientVisitTimestamp(
                    completedWalk.ended_at
                );


            const hasRoute =
                Array.isArray(
                    walkPoints
                ) &&
                walkPoints.length >=
                2;


            walkSummaryHtml =
                `

                    <div class="client-walk-summary-card">


                        <div class="client-walk-summary-heading">

                            <div>

                                <strong>
                                    Walk Summary
                                </strong>

                                <span>
                                    Automatically recorded by Paws in Stride.
                                </span>

                            </div>

                        </div>


                        <div class="client-walk-summary-stats">


                            <div class="client-walk-summary-stat">

                                <span class="client-walk-summary-stat-label">
                                    Walk Time
                                </span>

                                <strong>
                                    ${escapeHtml(
                                        duration
                                    )}
                                </strong>

                            </div>


                            <div class="client-walk-summary-stat">

                                <span class="client-walk-summary-stat-label">
                                    Distance
                                </span>

                                <strong>
                                    ${escapeHtml(
                                        distanceMiles
                                    )} mi
                                </strong>

                            </div>


                            <div class="client-walk-summary-stat">

                                <span class="client-walk-summary-stat-label">
                                    Started
                                </span>

                                <strong>
                                    ${escapeHtml(
                                        startedAt ||
                                        "—"
                                    )}
                                </strong>

                            </div>


                            <div class="client-walk-summary-stat">

                                <span class="client-walk-summary-stat-label">
                                    Finished
                                </span>

                                <strong>
                                    ${escapeHtml(
                                        finishedAt ||
                                        "—"
                                    )}
                                </strong>

                            </div>


                        </div>


                        ${
                            hasRoute

                                ? `

                                    <div
                                        id="client-walk-route-map-${report.visit_id}"
                                        class="client-walk-route-map"
                                        aria-label="Recorded dog walk route"
                                    ></div>

                                `

                                : `

                                    <div class="client-walk-route-empty">

                                        Route map unavailable for this walk.

                                    </div>

                                `
                        }


                        <div class="client-walk-summary-branding">

                            🐾 Recorded by Paws in Stride

                        </div>


                    </div>

                `;

        }

    }


    // ========================================
    // REPORT PET TITLE
    // ========================================

    const visitPetNames =
        visitPets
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


    let visitPetTitle =
        "Your Pet's Visit";


    if (
        visitPetNames.length ===
        1
    ) {


        visitPetTitle =
            `${visitPetNames[0]}'s Visit`;

    }


    if (
        visitPetNames.length >
        1
    ) {


        const finalPetName =
            visitPetNames[
                visitPetNames.length -
                1
            ];


        const leadingPetNames =
            visitPetNames.slice(
                0,
                -1
            );


        const combinedPetNames =
            leadingPetNames.length ===
            1

                ? `${leadingPetNames[0]} & ${finalPetName}`

                : `${leadingPetNames.join(
                    ", "
                )} & ${finalPetName}`;


        visitPetTitle =
            `${combinedPetNames}'s Visit`;

    }


    // ========================================
    // PHOTOS SECTION
    // ========================================

    const photosSectionHtml =
        `

            <div
                class="client-visit-report-section client-visit-report-photos-section"
            >

                <span class="client-visit-report-label">
                    Photos
                </span>


                <div class="client-visit-report-photo-grid">

                    ${photosHtml}

                </div>

            </div>

        `;


    // ========================================
    // RENDER REPORT
    // ========================================

    mount.innerHTML =
        `

            <div
                class="client-visit-report ${
                    walkingService
                        ? "client-visit-report-walk"
                        : "client-visit-report-nonwalk"
                } ${typeof pisKindClass === "function" ? pisKindClass(reportVisit) : ""}"
            >


                <div class="client-visit-report-header">

                    ${typeof pisKindIconHtml === "function" ? pisKindIconHtml(reportVisit, "pis-head-icon") : ""}

                    <div>

                        <span class="client-visit-report-eyebrow">
                            VISIT REPORT
                        </span>

                        <h5>
                            ${escapeHtml(
                                visitPetTitle
                            )}
                        </h5>

                        <p>
                            Here's everything from this completed visit.
                        </p>

                    </div>

                </div>


                <div class="client-visit-report-content">


                    <div class="client-visit-report-main">


                        <div class="client-visit-report-section">

                            <span class="client-visit-report-label">
                                Care Updates
                            </span>


                            <div class="client-visit-report-pet-care-list">

                                ${careHtml}

                            </div>

                        </div>


                        <div class="client-visit-report-section">

                            <span class="client-visit-report-label">
                                Notes
                            </span>

                            ${notesHtml}

                        </div>


                        ${
                            walkingService
                                ? photosSectionHtml
                                : ""
                        }


                    </div>


                    <div class="client-visit-report-side">


                        ${
                            walkingService

                                ? `

                                    <div class="client-visit-report-section">

                                        ${walkSummaryHtml}

                                    </div>

                                `

                                : photosSectionHtml
                        }


                    </div>


                </div>


            </div>

        `;

}

// ========================================
// CLIENT WALK DURATION
// ========================================

function formatClientWalkDuration(
    durationSeconds
) {


    const totalSeconds =
        Math.max(
            0,
            Math.round(
                Number(
                    durationSeconds ||
                    0
                )
            )
        );


    const hours =
        Math.floor(
            totalSeconds /
            3600
        );


    const minutes =
        Math.floor(
            (
                totalSeconds %
                3600
            ) /
            60
        );


    const seconds =
        totalSeconds %
        60;


    return [
        hours,
        minutes,
        seconds
    ]
        .map(
            value =>
                String(
                    value
                ).padStart(
                    2,
                    "0"
                )
        )
        .join(
            ":"
        );

}


// ========================================
// RENDER CLIENT WALK ROUTE MAP
// ========================================

function renderClientGoogleWalkRoute(
    visitId,
    walkPoints
) {


    const mapElement =
        document.getElementById(
            `client-walk-route-map-${visitId}`
        );


    if (
        !mapElement
    ) {

        return;

    }


    if (
        !Array.isArray(
            walkPoints
        ) ||
        walkPoints.length <
        2
    ) {


        mapElement.innerHTML =
            `

                <div class="client-walk-route-empty">
                    Route map unavailable.
                </div>

            `;


        return;

    }


    if (
        !window.google?.maps
    ) {


        mapElement.innerHTML =
            `

                <div class="client-walk-route-empty">
                    Route map couldn't be loaded.
                </div>

            `;


        return;

    }


    const path =
        walkPoints
            .map(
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
            )
            .filter(
                point =>
                    Number.isFinite(
                        point.lat
                    ) &&
                    Number.isFinite(
                        point.lng
                    )
            );


    if (
        path.length <
        2
    ) {


        mapElement.innerHTML =
            `

                <div class="client-walk-route-empty">
                    Route map unavailable.
                </div>

            `;


        return;

    }


    const map =
        new google.maps.Map(
            mapElement,
            {

                center:
                    path[0],

                zoom:
                    16,

                mapTypeControl:
                    false,

                streetViewControl:
                    false,

                fullscreenControl:
                    true

            }
        );


    const routeLine =
        new google.maps.Polyline({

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
            path[0],

        map,

        icon: {

            path:
                google.maps.SymbolPath.CIRCLE,

            scale:
                14,

            fillColor:
                "#22a447",

            fillOpacity:
                1,

            strokeColor:
                "#ffffff",

            strokeWeight:
                2

        },

        label: {

            text:
                "S",

            color:
                "#ffffff",

            fontWeight:
                "700"

        },

        title:
            "Walk started"

    });


    // ========================================
    // FINISH MARKER
    // ========================================

    new google.maps.Marker({

        position:
            path[
                path.length -
                1
            ],

        map,

        icon: {

            path:
                google.maps.SymbolPath.CIRCLE,

            scale:
                14,

            fillColor:
                "#dc3545",

            fillOpacity:
                1,

            strokeColor:
                "#ffffff",

            strokeWeight:
                2

        },

        label: {

            text:
                "F",

            color:
                "#ffffff",

            fontWeight:
                "700"

        },

        title:
            "Walk finished"

    });


    // ========================================
    // FIT ENTIRE ROUTE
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
        bounds
    );

}

// ========================================
// CLIENT VISIT DURATION
// ========================================

function getClientVisitDurationMinutes(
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
// CLIENT VISIT TIME
// ========================================

function formatClientVisitTimestamp(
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
// BOARDING DATE HELPERS
// ========================================

function getBoardingNightDates(
    startDate,
    endDate
) {

    const dates =
        [];


    const current =
        parseLocalDate(
            startDate
        );


    const end =
        parseLocalDate(
            endDate
        );


    while (
        current < end
    ) {

        dates.push(
            makeDateString(
                current.getFullYear(),
                current.getMonth(),
                current.getDate()
            )
        );


        current.setDate(
            current.getDate() +
            1
        );

    }


    return dates;

}


function addDaysToDateString(
    dateString,
    days
) {

    const date =
        parseLocalDate(
            dateString
        );


    date.setDate(
        date.getDate() +
        days
    );


    return makeDateString(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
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


    if (!element) {
        return null;
    }


    const value =
        element.value.trim();


    return value ||
        null;

}


function setMultilineDisplay(
    id,
    value,
    fallback
) {

    const element =
        document.getElementById(
            id
        );


    if (!element) {
        return;
    }


    element.innerHTML =
        value
            ? formatMultilineText(
                value
            )
            : escapeHtml(
                fallback
            );

}


function getInitials(
    name
) {

    const words =
        String(
            name || ""
        )
            .trim()
            .split(/\s+/)
            .filter(Boolean);


    if (
        words.length === 0
    ) {

        return "?";

    }


    if (
        words.length === 1
    ) {

        return words[0]
            .slice(0, 2)
            .toUpperCase();

    }


    return (
        words[0][0] +
        words[
            words.length - 1
        ][0]
    ).toUpperCase();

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
        dateString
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
    ).padStart(2, "0")}-${String(
        day
    ).padStart(2, "0")}`;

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


function formatDate(
    dateString
) {

    return parseLocalDate(
        dateString
    )
        .toLocaleDateString(
            "en-US",
            {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric"
            }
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
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric"
            }
        );

}


function formatPetBirthday(
    dateString
) {

    return parseLocalDate(
        dateString
    )
        .toLocaleDateString(
            "en-US",
            {
                month: "long",
                day: "numeric",
                year: "numeric"
            }
        );

}


function formatStatus(
    status
) {

    if (!status) {
        return "";
    }


    return status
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
        value ?? ""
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


function formatMultilineText(
    value
) {

    return escapeHtml(
        value
    ).replaceAll(
        "\n",
        "<br>"
    );

}


// ========================================
// PREVIEW CLEANUP
// ========================================

function clearPetPhotoPreviewUrl() {

    if (
        petPhotoPreviewObjectUrl
    ) {

        URL.revokeObjectURL(
            petPhotoPreviewObjectUrl
        );


        petPhotoPreviewObjectUrl =
            null;

    }

}


function clearClientPhotoPreviewUrl() {

    if (
        clientPhotoPreviewObjectUrl
    ) {

        URL.revokeObjectURL(
            clientPhotoPreviewObjectUrl
        );


        clientPhotoPreviewObjectUrl =
            null;

    }

}

// ========================================
// MOBILE PORTAL INTRO
// ========================================

function startMobilePortalIntro() {

    const intro =
        document.getElementById("mobile-portal-intro");

    const video =
        document.getElementById("mobile-portal-intro-video");

    function releaseIntroVideo() {
        if (!video) return;
        video.pause();
        video.removeAttribute("src");
        video.querySelectorAll("source").forEach(source => source.removeAttribute("src"));
        video.load();
    }

    const inactiveIntro = {
        dashboardFinished() {}
    };

    if (!intro || !video) {
        return inactiveIntro;
    }

    const isMobile =
        window.matchMedia("(max-width: 700px)").matches;

    const isInstalled =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true;

    const reducedMotion =
        window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

    if ((!isMobile && !isInstalled) || reducedMotion) {
        releaseIntroVideo();
        intro.remove();
        return inactiveIntro;
    }

    let dismissed = false;
    let dashboardFinished = false;
    let videoFinished = false;
    let safetyTimer;

    function dismissIntro() {

        if (dismissed) {
            return;
        }

        dismissed = true;

        window.clearTimeout(safetyTimer);

        document.removeEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        window.removeEventListener(
            "pagehide",
            dismissIntro
        );

        document.body.classList.remove(
            "portal-intro-open"
        );

        intro.classList.add("is-leaving");

        window.setTimeout(() => {

            releaseIntroVideo();
            intro.remove();

        }, 400);

    }

    let waitingForHomeCard = false;

    function finishWhenReady() {
        if (!(dashboardFinished && videoFinished) || waitingForHomeCard) {
            return;
        }

        // Let the Home photo card finish building behind the intro, so Home
        // appears with it already there (never more than 2.5 s extra).
        // Home complete: the Home card and the pets row with every face (client-polish.js)
        const homeCard = window.PisHomeReady?.({ fresh: true }) || window.PisHomeStar?.whenReady?.();

        if (!homeCard) {
            dismissIntro();
            return;
        }

        waitingForHomeCard = true;

        Promise.race([
            homeCard,
            new Promise(resolve => window.setTimeout(resolve, 2500))
        ]).then(dismissIntro, dismissIntro);
    }

    function handleVisibilityChange() {

        if (document.hidden) {
            dismissIntro();
        }

    }

    video.addEventListener(
        "ended",
        () => {

            videoFinished = true;
            // still loading: the paws show under the last frame (paw-loader.css)
            intro.classList.add("is-waiting");
            finishWhenReady();

        },
        { once: true }
    );

    video.addEventListener(
        "error",
        dismissIntro,
        { once: true }
    );

    video.querySelector("source")
        ?.addEventListener(
            "error",
            dismissIntro,
            { once: true }
        );

    document.addEventListener(
        "visibilitychange",
        handleVisibilityChange
    );

    window.addEventListener(
        "pagehide",
        dismissIntro,
        { once: true }
    );

    safetyTimer =
        window.setTimeout(dismissIntro, 15000);

    video.muted = true;
    video.defaultMuted = true;

    intro.classList.add("is-active");

    document.body.classList.add(
        "portal-intro-open"
    );

    try {

        const source = video.querySelector("source[data-src]");
        if (source && !source.hasAttribute("src")) {
            source.src = source.dataset.src;
            video.load();
        }

        const playback =
            video.play();

        if (playback && typeof playback.catch === "function") {
            playback.catch(dismissIntro);
        }

    } catch (error) {

        dismissIntro();

    }

    return {

        dashboardFinished(success) {

            dashboardFinished = true;

            if (!success) {
                dismissIntro();
                return;
            }

            finishWhenReady();

        }

    };

}


// ========================================
// RESTORE SAVED BOOKING DRAFT
// ========================================

async function restoreSavedBookingDraft(
    {
        allowBackNavigation = false
    } = {}
) {

    const params =
        new URLSearchParams(
            window.location.search
        );


    const editBookingRequested =
        params.get(
            "editBooking"
        ) ===
        "1";


    // ========================================
    // ONLY RESTORE WHEN RETURNING
    // FROM CHECKOUT
    // ========================================

    if (
        !editBookingRequested &&
        !allowBackNavigation
    ) {

        return false;

    }


    // ========================================
    // LOAD SAVED DRAFT
    // ========================================

    let rawDraft =
        null;


    try {

        rawDraft =
            window.sessionStorage
                .getItem(
                    "paws-in-stride-booking-draft"
                ) ||
            window.localStorage
                .getItem(
                    "paws-in-stride-booking-draft"
                );

    }
    catch (
        error
    ) {

        console.warn(
            "Booking draft storage unavailable:",
            error
        );


        return false;

    }


    if (!rawDraft) {

        return false;

    }


    let draft =
        null;


    try {

        draft =
            JSON.parse(
                rawDraft
            );

    }
    catch (
        error
    ) {

        console.warn(
            "Saved booking draft is invalid:",
            error
        );


        return false;

    }


    if (
        !draft ||
        typeof draft !==
            "object" ||
        !draft.serviceType
    ) {

        return false;

    }


    try {

        // ========================================
        // MAKE SURE PRICING IS AVAILABLE
        // ========================================

        if (
            currentServicePrices
                .length ===
            0
        ) {

            await loadMyServicePrices();

        }


        // ========================================
        // OPEN SERVICES SCREEN
        // ========================================

        if (
            mobileAppNavigationQuery.matches
        ) {

            closeClientMessaging();


            setMobileAppScreen(
                "services"
            );


            setActiveMobileAppTab(
                "services"
            );

        }


        bookingSection.style.display =
            "block";


        // ========================================
        // RESTORE PRIMARY PET
        // ========================================

        if (
            bookingPetSelect
        ) {

            bookingPetSelect.value =
                draft.primaryPetId
                    ? String(
                        draft.primaryPetId
                    )
                    : "";

        }


        renderAdditionalPets();


        // ========================================
        // RESTORE ADDITIONAL PETS
        // ========================================

        const additionalPetIds =
            new Set(
                Array.isArray(
                    draft.additionalPetIds
                )
                    ? draft.additionalPetIds
                        .map(
                            petId =>
                                Number(
                                    petId
                                )
                        )
                    : []
            );


        document
            .querySelectorAll(
                ".additional-pet-checkbox"
            )
            .forEach(
                checkbox => {

                    checkbox.checked =
                        additionalPetIds.has(
                            Number(
                                checkbox.value
                            )
                        );

                }
            );


        updateAdditionalPetsHelp();


        // ========================================
        // RESTORE SERVICE TYPE
        // ========================================

        serviceTypeSelect.value =
            draft.serviceType ||
            "";


        handleServiceTypeChange();


        // ========================================
        // RESTORE SERVICE OPTION
        // ========================================

        serviceOptionSelect.value =
            draft.serviceOption ||
            "";


        const timeWindows =
            Array.isArray(
                draft.timeWindows
            )
                ? draft.timeWindows
                    .filter(
                        Boolean
                    )
                : [];


        // ========================================
        // WALKING / DROP-IN TIMES
        // ========================================

        if (
            draft.serviceType ===
                "Dog Walking" ||
            draft.serviceType ===
                "Drop-In Visit"
        ) {

            await populatePreferredTimeWindows();


            document
                .querySelectorAll(
                    ".booking-time-row-additional"
                )
                .forEach(
                    row => {

                        row.remove();

                    }
                );


            populateBookingTimeSelect(
                bookingTime,
                timeWindows[0] ||
                    ""
            );


            bookingTime.dataset.previousValue =
                bookingTime.value ||
                "";


            timeWindows
                .slice(1)
                .forEach(
                    timeWindow => {

                        createAdditionalBookingTimeRow(
                            timeWindow
                        );

                    }
                );


            syncBookingTimeWindowControls();

        }


        // ========================================
        // PET SITTING TIME
        // ========================================

        if (
            draft.serviceType ===
            "Pet Sitting"
        ) {

            populatePetSittingTimeBlocks();


            bookingTime.value =
                timeWindows[0] ||
                "";


            bookingTime.dataset.previousValue =
                bookingTime.value ||
                "";

        }


        // ========================================
        // RESTORE EXACT VISITS
        // ========================================

        selectedVisits =
            Array.isArray(
                draft.selectedVisits
            )
                ? draft.selectedVisits
                    .filter(
                        visit =>
                            visit &&
                            visit.date &&
                            visit.timeWindow
                    )
                    .map(
                        visit => ({

                            date:
                                visit.date,

                            timeWindow:
                                visit.timeWindow

                        })
                    )
                : [];


        // ========================================
        // RESTORE SELECTED DATES
        // ========================================

        selectedDates =
            Array.isArray(
                draft.selectedDates
            )
                ? [
                    ...new Set(
                        draft.selectedDates
                            .filter(
                                Boolean
                            )
                    )
                ].sort()
                : [];


        if (
            selectedDates.length ===
                0 &&
            selectedVisits.length >
                0
        ) {

            rebuildSelectedDatesFromVisits();

        }


        sortSelectedBookingVisits();


        // ========================================
        // RESTORE CALENDAR MONTH
        // ========================================

        if (
            Number.isInteger(
                draft.calendarYear
            )
        ) {

            calendarYear =
                draft.calendarYear;

        }


        if (
            Number.isInteger(
                draft.calendarMonth
            )
        ) {

            calendarMonth =
                draft.calendarMonth;

        }


        // ========================================
        // REBUILD ADDITIONAL PET DISPLAY
        // ========================================

        renderAdditionalPets();


        // ========================================
        // REFRESH BOOKING UI
        // ========================================

        renderSelectedDates();

        renderBookingCalendar();

        updateBookingTotal();


        if (
            draft.serviceType ===
                "Dog Walking" ||
            draft.serviceType ===
                "Drop-In Visit"
        ) {

            await refreshPreferredTimeWindowAvailability();

        }


        // ========================================
        // CLEAR BOOKING MESSAGE
        // ========================================

        const message =
            document.getElementById(
                "booking-message"
            );


        if (message) {

            message.textContent =
                "";

        }


        // ========================================
        // DRAFT SUCCESSFULLY RESTORED
        // ========================================

        window.sessionStorage
            .removeItem(
                "paws-in-stride-booking-draft"
            );


        // ========================================
        // CLEAN EDIT FLAG FROM URL
        // ========================================

        if (
            editBookingRequested
        ) {

            const cleanUrl =
                new URL(
                    window.location.href
                );


            cleanUrl.searchParams.delete(
                "editBooking"
            );


            window.history.replaceState(
                {},
                "",
                cleanUrl.pathname +
                    cleanUrl.search +
                    cleanUrl.hash
            );

        }


        // ========================================
        // OPEN REQUEST SERVICE ON DESKTOP
        // ========================================
        
        const editRequestServiceButton =
            document.getElementById(
                "request-walk-button"
            );
        
        
        if (
            editRequestServiceButton
        ) {
        
            editRequestServiceButton.click();
        
        }
        
        
        // ========================================
        // POSITION RESTORED FORM
        // ========================================
        
        window.requestAnimationFrame(
            () => {
        
                window.requestAnimationFrame(
                    () => {
        
                        bookingSection
                            ?.scrollIntoView({
                                behavior:
                                    "auto",
        
                                block:
                                    "start"
                            });
        
                    }
                );
        
            }
        );
        
        
        return true;

    }
    catch (
        error
    ) {

        console.error(
            "Booking draft restoration failed:",
            error
        );


        return false;

    }

}


// ========================================
// SAFARI / IOS BACK SWIPE RESTORE
// ========================================

window.addEventListener(
    "pageshow",
    event => {

        if (
            !event.persisted
        ) {

            return;

        }


        window.setTimeout(
            () => {

                restoreSavedBookingDraft({
                    allowBackNavigation:
                        true
                });

            },
            0
        );

    }
);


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
// LOAD
// ========================================

async function initializeClientPortal() {

    const portalIntro =
        startMobilePortalIntro();

    window.setTimeout(
        hidePawsSplash,
        4000
    );

    if (
        document.getElementById(
            "mobile-portal-intro"
        )
    ) {
        hidePawsSplash();
    }

    let dashboardReady = false;

    const fastStarted =
        await fastStartClientFromCache();

    if (!fastStarted) {
        document.documentElement.classList.remove(
            "pis-instant-start"
        );
    }

    if (fastStarted) {
        dashboardReady = true;

        portalIntro.dashboardFinished(true);

        hidePawsSplash();

        initializeClientMessaging().catch(error => {
            console.error(
                "Client messaging initialization failed:",
                error
            );
        });

        void restoreClientView();
    }

    try {
        await loadDashboard({
            background: fastStarted
        });

        const dashboardContent =
            document.getElementById(
                "dashboard-content"
            );

        dashboardReady =
            fastStarted ||
            dashboardContent?.style.display === "block";

        // ========================================
        // RESTORE CHECKOUT EDIT DRAFT
        // ========================================

        if (dashboardReady) {
            await restoreSavedBookingDraft();
        }

    } catch (error) {
        console.error(
            "Client dashboard initialization failed:",
            error
        );

        const loading =
            document.getElementById(
                "loading"
            );

        if (loading && !fastStarted) {
            loading.textContent = "We couldn't load your portal. Please refresh to try again."; loading.dataset.pisTone = "error";
        }

    } finally {
        if (!fastStarted) {
            portalIntro.dashboardFinished(
                dashboardReady
            );

            hidePawsSplash();

            if (dashboardReady) {
                void restoreClientView();
            }
        }
    }

    if (
        dashboardReady &&
        currentUser &&
        currentProfile &&
        String(currentProfile.role || "")
            .trim()
            .toLowerCase() !== "admin"
    ) {

        // ========================================
        // LOAD CURRENT LIVE WALK STATE
        // ========================================

        await refreshClientLiveWalks();

        // ========================================
        // CLIENT REALTIME VISITS + WALKS
        // ========================================

        subscribeToClientVisitRealtime();

        subscribeToClientWalkRealtime();

        // ========================================
        // START LIVE WALK TIMER
        // ========================================

        startClientLiveWalkTimer();

        // ========================================
        // RENDER LIVE WALK STATE
        // ========================================

        renderSelectedUpcomingServices();

        await renderMobileHomeDashboard();

        try {
            await initializeClientMessaging();

        } catch (error) {
            console.error(
                "Client messaging initialization failed:",
                error
            );
        }
    }
}

// ========================================
// START AFTER CLIENT PATCHES ARE READY
// ========================================

let clientPortalStartQueued = false;

function queueClientPortalStart() {

    if (clientPortalStartQueued) {
        return;
    }

    clientPortalStartQueued = true;

    window.setTimeout(() => {
        initializeClientPortal().catch(error => {
            console.error(
                "Client portal startup failed:",
                error
            );
        });
    }, 0);
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        queueClientPortalStart,
        { once: true }
    );
} else {
    queueClientPortalStart();
}

// ========================================
// LOGOUT
// ========================================

// ========================================
// LOGOUT CONFIRMATION
// ========================================
// Asks before logging out, in the same style as the other
// confirmation popups (like Cancel Service).
// ========================================

let clientLogoutRunning =
    false;

async function logoutClient() {

    // The header button can fire twice (its own handler and the menu's).
    if (clientLogoutRunning) {
        return;
    }

    clientLogoutRunning = true;

    try {

        if (await confirmClientLogout()) {
            await logoutClientNow();
        }

    } finally {

        clientLogoutRunning = false;

    }

}

function confirmClientLogout() {

    document.getElementById("client-logout-modal")?.remove();

    const previousFocus =
        document.activeElement;

    const name =
        currentProfile?.full_name ||
        "";

    const email =
        currentProfile?.email ||
        currentUser?.email ||
        "";

    const overlay =
        document.createElement("div");

    overlay.id =
        "client-logout-modal";

    overlay.className =
        "client-cancellation-modal client-logout-modal";

    overlay.innerHTML = `
        <div
            class="client-cancellation-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="client-logout-title"
            aria-describedby="client-logout-message"
        >
            <div class="client-cancellation-header">
                <div>
                    <span class="client-cancellation-eyebrow" style="color:#1f7bc2">
                        Paws in Stride
                    </span>
                    <h3 id="client-logout-title">
                        Log out?
                    </h3>
                </div>
                <button
                    type="button"
                    class="client-cancellation-close"
                    data-client-logout-close
                    aria-label="Close"
                >×</button>
            </div>
            ${
                name || email
                    ? `<div class="client-cancellation-service">
                        <strong>Signed in as ${escapeHtml(name || email)}</strong>
                        ${name && email ? `<span>${escapeHtml(email)}</span>` : ""}
                    </div>`
                    : ""
            }
            <p id="client-logout-message" class="client-cancellation-note">
                You’ll need to sign in again to book services and see your pet’s updates.
            </p>
            <div class="client-cancellation-actions">
                <button
                    type="button"
                    class="secondary-button"
                    data-client-logout-close
                >
                    Stay Signed In
                </button>
                <button
                    type="button"
                    class="client-cancellation-confirm"
                    data-client-logout-confirm
                >
                    Log Out
                </button>
            </div>
        </div>
    `;

    return new Promise(resolve => {

        let answered =
            false;

        function answer(confirmed) {

            if (answered) {
                return;
            }

            answered = true;
            document.removeEventListener("keydown", onKey, true);

            if (confirmed) {
                // Stay up, showing progress, until the login page opens.
                overlay.querySelectorAll("button").forEach(button => {
                    button.disabled = true;
                });
                overlay.querySelector("[data-client-logout-confirm]").textContent =
                    "Logging Out…";
            } else {
                overlay.remove();
                if (previousFocus?.isConnected) {
                    previousFocus.focus({ preventScroll: true });
                }
            }

            resolve(confirmed);

        }

        function onKey(event) {
            if (event.key === "Escape") {
                event.preventDefault();
                answer(false);
            }
        }

        overlay.addEventListener("click", event => {
            if (
                event.target === overlay ||
                event.target.closest("[data-client-logout-close]")
            ) {
                answer(false);
            } else if (
                event.target.closest("[data-client-logout-confirm]")
            ) {
                answer(true);
            }
        });

        document.addEventListener("keydown", onKey, true);
        document.body.appendChild(overlay);

        overlay
            .querySelector(".secondary-button[data-client-logout-close]")
            ?.focus({ preventScroll: true });

    });

}

async function logoutClientNow() {

    // stop remembering this screen: after Log Out the next sign-in starts on Home
    clientViewReady = false;

// Don't leave this account's saved copy on a shared device.
    clearClientFastStart();

    // Android app: stop sending this account's alerts to this phone.
    if (window.PisNativePush) {
        await window.PisNativePush.release();
    }

    try {

        // ========================================
        // SIGN OUT
        // ========================================

        const {
            error
        } =
            await supabaseClient
                .auth
                .signOut();


        if (error) {

            throw error;

        }


        // ========================================
        // CLEAR LOCAL CLIENT STATE
        // ========================================

        currentUser =
            null;

        currentProfile =
            null;

        currentHousehold =
            null;

        currentPropertyAccess =
            null;

        currentPets =
            [];

        currentVisits =
            [];

        currentVisitPets =
            [];


        // ========================================
        // RETURN TO LOGIN
        // ========================================

        window.location.replace(
            "./login.html"
        );

    }
    catch (error) {

        console.error(
            "Logout error:",
            error
        );

        document.getElementById("client-logout-modal")?.remove();

        (window.pisNotice || window.alert)(
            "We couldn’t log you out. Please check your connection and try again."
        );

    }

}


// ========================================
// ORIGINAL / HIDDEN LOGOUT BUTTON
// ========================================

document
    .getElementById(
        "logout-button"
    )
    ?.addEventListener(
        "click",
        logoutClient
    );


// ========================================
// HEADER LOGOUT BUTTON
// ========================================

document
    .querySelector(
        ".client-header-logout-button"
    )
    ?.addEventListener(
        "click",
        logoutClient
    );

// ========================================
// CLIENT MESSAGING
// ========================================

let clientConversation =
    null;

let clientMessages =
    [];

let clientMessageChannel =
    null;

let clientMessagingInitialized =
    false;


// ========================================
// INITIALIZE CLIENT MESSAGING
// ========================================

async function initializeClientMessaging() {

    if (
        clientMessagingInitialized ||
        !currentUser
    ) {
        return;
    }


    clientMessagingInitialized =
        true;


    setupClientMessageEvents();


    try {

        await getOrCreateClientConversation();

        await loadClientMessages();

        subscribeToClientMessages();

    } catch (error) {

        console.error(
            "Client messaging initialization error:",
            error
        );


        showClientMessageError(
            "Messages are temporarily unavailable."
        );

    }

}


// ========================================
// GET OR CREATE CONVERSATION
// ========================================

async function getOrCreateClientConversation() {

    const {
        data: existingConversation,
        error: conversationError
    } =
        await supabaseClient
            .from("conversations")
            .select("*")
            .eq(
                "client_id",
                currentUser.id
            )
            .maybeSingle();


    if (conversationError) {

        throw conversationError;

    }


    if (existingConversation) {

        clientConversation =
            existingConversation;

        return;

    }


    const {
        data: newConversation,
        error: createError
    } =
        await supabaseClient
            .from("conversations")
            .insert({
                client_id:
                    currentUser.id
            })
            .select()
            .single();


    if (createError) {

        /*
         * A second browser/tab could theoretically
         * create the conversation at the same time.
         * Because client_id is unique, simply fetch
         * the conversation again if that happens.
         */

        const {
            data: retryConversation,
            error: retryError
        } =
            await supabaseClient
                .from("conversations")
                .select("*")
                .eq(
                    "client_id",
                    currentUser.id
                )
                .maybeSingle();


        if (
            retryError ||
            !retryConversation
        ) {

            throw createError;

        }


        clientConversation =
            retryConversation;

        return;

    }


    clientConversation =
        newConversation;

}


// ========================================
// LOAD CLIENT MESSAGES
// ========================================

async function loadClientMessages() {

    if (!clientConversation) {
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
                clientConversation.id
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


    clientMessages =
        data || [];


    renderClientMessages();

    updateClientMessageUnreadBadge();

}


// ========================================
// CLIENT MESSAGE EVENTS
// ========================================

function setupClientMessageEvents() {

    const launcher =
        document.getElementById(
            "client-message-launcher"
        );

    const closeButton =
        document.getElementById(
            "client-message-close"
        );

    const backdrop =
        document.getElementById(
            "client-message-backdrop"
        );

    const form =
        document.getElementById(
            "client-message-form"
        );

    const input =
        document.getElementById(
            "client-message-input"
        );


    launcher
        ?.addEventListener(
            "click",
            openClientMessaging
        );


    closeButton
        ?.addEventListener(
            "click",
            closeClientMessaging
        );


    backdrop
        ?.addEventListener(
            "click",
            closeClientMessaging
        );


    form
        ?.addEventListener(
            "submit",
            sendClientMessage
        );


    input
        ?.addEventListener(
            "input",
            autoResizeClientMessageInput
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


    document
        .addEventListener(
            "keydown",
            event => {

                if (
                    event.key ===
                    "Escape"
                ) {

                    closeClientMessaging();

                }

            }
        );

}


// ========================================
// OPEN CLIENT MESSAGING
// ========================================

async function openClientMessaging() {

    const drawer =
        document.getElementById(
            "client-message-drawer"
        );

    const launcher =
        document.getElementById(
            "client-message-launcher"
        );

    const backdrop =
        document.getElementById(
            "client-message-backdrop"
        );

    const input =
        document.getElementById(
            "client-message-input"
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
        "client-messaging-open"
    );


    scrollClientMessagesToBottom();


    await markClientMessagesRead();


    window.setTimeout(
        () => {

            input?.focus();

        },
        180
    );

}


// ========================================
// CLOSE CLIENT MESSAGING
// ========================================

function closeClientMessaging() {

    const drawer =
        document.getElementById(
            "client-message-drawer"
        );

    const launcher =
        document.getElementById(
            "client-message-launcher"
        );

    const backdrop =
        document.getElementById(
            "client-message-backdrop"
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
        "client-messaging-open"
    );

}


// ========================================
// SEND CLIENT MESSAGE
// ========================================

async function sendClientMessage(
    event
) {

    event.preventDefault();


    if (
        !currentUser ||
        !clientConversation
    ) {
        return;
    }


    const input =
        document.getElementById(
            "client-message-input"
        );

    const sendButton =
        document.getElementById(
            "client-message-send"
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

        showClientMessageError(
            "Messages cannot be longer than 5,000 characters."
        );

        return;

    }


    clearClientMessageError();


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
                        clientConversation.id,

                    sender_id:
                        currentUser.id,

                    body
                })
                .select(
                    `
                    id,
                    conversation_id,
                    sender_id,
                    body,
                    read_at,
                    created_at
                    `
                )
                .single();


        if (error) {

            throw error;

        }


        addClientMessageIfMissing(
            data
        );


        if (input) {

            input.value =
                "";

            input.style.height =
                "";

            input.focus();

        }


        renderClientMessages();

        scrollClientMessagesToBottom();

    } catch (error) {

        console.error(
            "Send client message error:",
            error
        );


        showClientMessageError(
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
// RENDER CLIENT MESSAGES
// ========================================

function renderClientMessages() {

    const list =
        document.getElementById(
            "client-message-list"
        );


    if (!list) {
        return;
    }


    list.innerHTML =
        "";


    if (
        clientMessages.length ===
        0
    ) {

        const empty =
            document.createElement(
                "div"
            );


        empty.className =
            "client-message-empty";


        empty.textContent =
            "No messages yet. Send us a message anytime you have a question or something we should know.";


        list.appendChild(
            empty
        );


        return;

    }


    clientMessages
        .forEach(
            message => {

                const isClient =
                    message.sender_id ===
                    currentUser.id;


                const row =
                    document.createElement(
                        "div"
                    );


                row.className =
                    `client-message-row ${
                        isClient
                            ? "is-client"
                            : "is-business"
                    }`;


                row.dataset.messageId =
                    message.id;


                const sender =
                    document.createElement(
                        "div"
                    );


                sender.className =
                    "client-message-sender";


                sender.textContent =
                    isClient
                        ? "You"
                        : message.sender_name
                            ? `${String(message.sender_name).trim().split(/\s+/)[0]} \u00b7 Paws in Stride`
                            : "Paws in Stride";


                const bubble =
                    document.createElement(
                        "div"
                    );


                bubble.className =
                    "client-message-bubble";


                /*
                 * textContent intentionally used instead of
                 * innerHTML so user messages cannot inject HTML.
                 */

                bubble.textContent =
                    message.body;


                const time =
                    document.createElement(
                        "div"
                    );


                time.className =
                    "client-message-time";


                time.textContent =
                    formatClientMessageTime(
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


    scrollClientMessagesToBottom();

}


// ========================================
// FORMAT MESSAGE TIME
// ========================================

function formatClientMessageTime(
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
// ADD MESSAGE IF MISSING
// ========================================

function addClientMessageIfMissing(
    message
) {

    if (!message) {
        return;
    }


    const alreadyExists =
        clientMessages.some(
            existingMessage =>
                Number(
                    existingMessage.id
                ) ===
                Number(
                    message.id
                )
        );


    if (alreadyExists) {
        return;
    }


    clientMessages.push(
        message
    );


    clientMessages.sort(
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
// REALTIME CLIENT MESSAGES
// ========================================

function subscribeToClientMessages() {

    if (
        !clientConversation ||
        clientMessageChannel
    ) {
        return;
    }


    clientMessageChannel =
        supabaseClient
            .channel(
                `client-messages-${clientConversation.id}`
            )
            .on(
                "postgres_changes",
                {
                    event:
                        "INSERT",

                    schema:
                        "public",

                    table:
                        "messages",

                    filter:
                        `conversation_id=eq.${clientConversation.id}`
                },
                payload => {

                    const newMessage =
                        payload.new;


                    addClientMessageIfMissing(
                        newMessage
                    );


                    renderClientMessages();


                    const drawer =
                        document.getElementById(
                            "client-message-drawer"
                        );


                    const drawerIsOpen =
                        drawer
                            ?.classList
                            .contains(
                                "is-open"
                            );


                    if (
                        newMessage.sender_id !==
                        currentUser.id
                    ) {

                        if (drawerIsOpen) {

                            markClientMessagesRead();

                        } else {

                            updateClientMessageUnreadBadge();

                        }

                    }

                }
            )
            .subscribe();

}


// ========================================
// MARK CLIENT MESSAGES READ
// ========================================

async function markClientMessagesRead() {

    if (
        !currentUser ||
        !clientConversation
    ) {
        return;
    }


    const unreadMessages =
        clientMessages.filter(
            message =>
                message.sender_id !==
                    currentUser.id &&
                !message.read_at
        );


    if (
        unreadMessages.length ===
        0
    ) {

        updateClientMessageUnreadBadge();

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
                clientConversation.id
            )
            .neq(
                "sender_id",
                currentUser.id
            )
            .is(
                "read_at",
                null
            );


    if (error) {

        console.error(
            "Mark client messages read error:",
            error
        );

        return;

    }


    clientMessages =
        clientMessages.map(
            message => {

                if (
                    message.sender_id !==
                        currentUser.id &&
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


    updateClientMessageUnreadBadge();

}


// ========================================
// UPDATE UNREAD BADGE
// ========================================

function updateClientMessageUnreadBadge() {

    const badge =
        document.getElementById(
            "client-message-unread-badge"
        );


    if (
        !badge ||
        !currentUser
    ) {
        return;
    }


    const unreadCount =
        clientMessages.filter(
            message =>
                message.sender_id !==
                    currentUser.id &&
                !message.read_at
        )
        .length;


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
// MESSAGE INPUT AUTO RESIZE
// ========================================

function autoResizeClientMessageInput(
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
// SCROLL MESSAGES TO BOTTOM
// ========================================

function scrollClientMessagesToBottom() {

    const list =
        document.getElementById(
            "client-message-list"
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
// CLIENT MESSAGE ERROR
// ========================================

function showClientMessageError(
    message
) {

    const errorElement =
        document.getElementById(
            "client-message-error"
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
// CLEAR CLIENT MESSAGE ERROR
// ========================================

function clearClientMessageError() {

    const errorElement =
        document.getElementById(
            "client-message-error"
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
// CLIENT APP NAVIGATION
// ========================================

function openClientNavigation() {

    const drawer =
        document.getElementById(
            "client-navigation-drawer"
        );

    const backdrop =
        document.getElementById(
            "client-navigation-backdrop"
        );

    const menuButton =
        document.getElementById(
            "client-menu-button"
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


    drawer
        ?.setAttribute(
            "aria-hidden",
            "false"
        );


    menuButton
        ?.setAttribute(
            "aria-expanded",
            "true"
        );


    document.body
        .classList
        .add(
            "client-navigation-open"
        );

}


// ========================================
// CLOSE CLIENT APP NAVIGATION
// ========================================

function closeClientNavigation() {

    const drawer =
        document.getElementById(
            "client-navigation-drawer"
        );

    const backdrop =
        document.getElementById(
            "client-navigation-backdrop"
        );

    const menuButton =
        document.getElementById(
            "client-menu-button"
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


    drawer
        ?.setAttribute(
            "aria-hidden",
            "true"
        );


    menuButton
        ?.setAttribute(
            "aria-expanded",
            "false"
        );


    document.body
        .classList
        .remove(
            "client-navigation-open"
        );

}


// ========================================
// SCROLL TO CLIENT DASHBOARD SECTION
// ========================================

function scrollToClientDashboardSection(
    sectionId
) {

    const section =
        document.getElementById(
            sectionId
        );


    if (!section) {
        return;
    }


    closeClientNavigation();


    window.setTimeout(
        () => {

            section.scrollIntoView({

                behavior:
                    "smooth",

                block:
                    "start"

            });

        },
        120
    );

}


// ========================================
// CLIENT NAVIGATION ACTIONS
// ========================================

document
    .getElementById(
        "client-menu-button"
    )
    ?.addEventListener(
        "click",
        openClientNavigation
    );


document
    .getElementById(
        "client-navigation-close"
    )
    ?.addEventListener(
        "click",
        closeClientNavigation
    );


document
    .getElementById(
        "client-navigation-backdrop"
    )
    ?.addEventListener(
        "click",
        closeClientNavigation
    );


document
    .getElementById(
        "client-navigation-drawer"
    )
    ?.addEventListener(
        "click",
        event => {


            const sectionButton =
                event.target.closest(
                    "[data-client-navigation-target]"
                );


            if (sectionButton) {

                const sectionId =
                    sectionButton.dataset
                        .clientNavigationTarget;


                scrollToClientDashboardSection(
                    sectionId
                );


                return;

            }


            const actionButton =
                event.target.closest(
                    "[data-client-navigation-action]"
                );


            if (!actionButton) {
                return;
            }


            const action =
                actionButton.dataset
                    .clientNavigationAction;


            if (
                action ===
                "home"
            ) {

                closeClientNavigation();


                window.setTimeout(
                    () => {

                        window.scrollTo({

                            top:
                                0,

                            behavior:
                                "smooth"

                        });

                    },
                    120
                );


                return;

            }


            if (
                action ===
                "messages"
            ) {

                closeClientNavigation();


                window.setTimeout(
                    () => {

                        document
                            .getElementById(
                                "client-message-launcher"
                            )
                            ?.click();

                    },
                    180
                );


                return;

            }


            if (
                action ===
                "request"
            ) {

                closeClientNavigation();


                window.setTimeout(
                    () => {

                        document
                            .getElementById(
                                "request-walk-button"
                            )
                            ?.click();

                    },
                    180
                );


                return;

            }


            if (
                action ===
                "logout"
            ) {

                closeClientNavigation();


                document
                    .getElementById(
                        "logout-button"
                    )
                    ?.click();

            }

        }
    );


// ========================================
// CLOSE NAVIGATION WITH ESCAPE
// ========================================

document
    .addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                "Escape"
            ) {

                closeClientNavigation();

            }

        }
    );


// ========================================
// SYNC MESSAGE UNREAD BADGE TO NAVIGATION
// ========================================

function syncClientNavigationMessageBadge() {

    const messageBadge =
        document.getElementById(
            "client-message-unread-badge"
        );


    const desktopNavigationBadge =
        document.getElementById(
            "client-navigation-message-badge"
        );


    const mobileNavigationBadge =
        document.getElementById(
            "client-bottom-message-badge"
        );


    if (!messageBadge) {
        return;
    }


    const unreadCount =
        messageBadge.textContent
            ?.trim() ||
        "0";


    const messageBadgeVisible =
        messageBadge.style.display !==
        "none";


    if (desktopNavigationBadge) {

        desktopNavigationBadge.textContent =
            unreadCount;


        desktopNavigationBadge.style.display =
            messageBadgeVisible
                ? "flex"
                : "none";

    }


    if (mobileNavigationBadge) {

        mobileNavigationBadge.textContent =
            unreadCount;


        mobileNavigationBadge.style.display =
            messageBadgeVisible
                ? "flex"
                : "none";

    }

}


// ========================================
// MOBILE APP NAVIGATION
// ========================================

const mobileAppNavigation =
    document.getElementById(
        "client-bottom-navigation"
    );


const mobileAppNavigationQuery =
    window.matchMedia(
        "(max-width: 700px)"
    );


// ========================================
// SET ACTIVE MOBILE TAB
// ========================================

function setActiveMobileAppTab(
    activeTab
) {

    const buttons =
        document.querySelectorAll(
            "[data-client-app-tab]"
        );


    buttons.forEach(
        button => {

            const tab =
                button.dataset
                    .clientAppTab;


            const isActive =
                tab ===
                activeTab;


            button.classList.toggle(
                "client-bottom-nav-item-active",
                isActive
            );


            if (isActive) {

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

}


// ========================================
// SCROLL TO MOBILE APP SECTION
// ========================================

function scrollToMobileAppSection(
    sectionId
) {

    const section =
        document.getElementById(
            sectionId
        );


    if (!section) {
        return;
    }


    section.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}

// ========================================
// MOBILE HOME DASHBOARD
// ========================================

function openClientServiceDate(visit) {
    selectedUpcomingDate = visit.visit_date;
    const date = parseLocalDate(visit.visit_date);
    upcomingCalendarYear = date.getFullYear();
    upcomingCalendarMonth = date.getMonth();
    renderUpcomingCalendar();
    renderSelectedUpcomingServices();
    void handleMobileAppTab("services");
}

async function openClientHomeVisitReport(visit) {
    selectedUpcomingDate = visit.visit_date;
    const date = parseLocalDate(visit.visit_date);
    upcomingCalendarYear = date.getFullYear();
    upcomingCalendarMonth = date.getMonth();
    renderUpcomingCalendar();
    renderSelectedUpcomingServices();
    closeClientMessaging();
    if (window.matchMedia("(max-width: 700px)").matches) {
        setMobileAppScreen("services");
        setActiveMobileAppTab("services");
    } else {
        document.getElementById("services-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const button = document.querySelector(`[data-client-visit-report-open="${visit.id}"]`);
    if (!button) return;
    await toggleClientVisitReport(visit.id, button);
    getClientVisitReportMount(visit.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ========================================
// LATEST UPDATE: WHICH UPDATE, AND ITS PHOTO
// ========================================
// Shared with the top card (portal-home-star.js), which shows a different photo between visits.
// One set of lookups serves both: the answer is kept for 5 seconds while the visits it came from are unchanged.
let clientHomeLatestPick = null;            // { key, at, promise }

function pickClientHomeLatestUpdate() {
    const completed = currentVisits.filter(visit => !isClientBoardingService(visit) &&
        (String(visit.status || "").toLowerCase() === "completed" || visit.completed_at) &&
        String(visit.visit_date || "") <= getLocalDateString())
        .sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date)) ||
            (new Date(b.completed_at || 0).getTime() - new Date(a.completed_at || 0).getTime()));
    const boarding = clientBoardingData.loaded ? clientBoardingData.latest : null;
    const key = [currentUser?.id || "", completed.map(v => `${v.id}:${v.completed_at || ""}`).join(","),
        boarding?.id || "", boarding?.published_at || ""].join("|");
    if (clientHomeLatestPick && clientHomeLatestPick.key === key && Date.now() - clientHomeLatestPick.at < 5000) {
        return clientHomeLatestPick.promise;
    }
    const promise = (async () => {
        let ordinary = null;
        if (completed.length) {
            const result = await supabaseClient.from("visit_reports")
                .select("id, visit_id, notes, created_at, published_at")
                .in("visit_id", completed.map(v => v.id));
            if (result.error) throw result.error;
            const visit = completed.find(v => (result.data || []).some(r => Number(r.visit_id) === Number(v.id)));
            if (visit) ordinary = { visit, report: result.data.find(r => Number(r.visit_id) === Number(visit.id)) };
        }
        const boardingWins = boarding && (!ordinary || new Date(boarding.published_at).getTime() >=
            new Date(ordinary.report.published_at || ordinary.visit.completed_at || ordinary.report.created_at).getTime());
        if (boardingWins) {
            const path = [...(boarding.boarding_update_photos || [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path || null;
            return { kind: "boarding", boarding, path };
        }
        if (!ordinary) return { kind: null, path: null };
        const { visit, report } = ordinary;
        const [walk, photo] = await Promise.all([
            supabaseClient.from("visit_walks").select("duration_seconds, distance_meters")
                .eq("visit_id", visit.id).eq("status", "completed").maybeSingle(),
            supabaseClient.from("visit_photos").select("storage_path")
                .eq("visit_id", visit.id).eq("photo_type", "visit")
                .order("sort_order", { ascending: true }).order("created_at", { ascending: true }).limit(1).maybeSingle()
        ]);
        if (walk.error) throw walk.error;
        if (photo.error) throw photo.error;
        return { kind: "visit", visit, report, walk: walk.data || null, path: photo.data?.storage_path || null };
    })();
    clientHomeLatestPick = { key, at: Date.now(), promise };
    promise.catch(() => { if (clientHomeLatestPick?.promise === promise) clientHomeLatestPick = null; });
    return promise;
}
window.pickClientHomeLatestUpdate = pickClientHomeLatestUpdate;

// ========================================
// LATEST UPDATE PHOTO (kept steady through refreshes)
// ========================================
const clientHomeLatestPhotoUrls = new Map();       // storage path -> { url, at }

async function clientHomeLatestPhotoUrl(path) {
    const known = clientHomeLatestPhotoUrls.get(path);
    if (known && Date.now() - known.at < 45 * 60 * 1000) return known.url;      // signed links last an hour
    const url = await signedClientBoardingPhoto(path);
    if (url) clientHomeLatestPhotoUrls.set(path, { url, at: Date.now() });
    return url;
}

function preloadClientHomeLatestPhoto(url) {
    return new Promise(resolve => {
        const image = new Image();
        let settled = false;
        const done = () => { if (!settled) { settled = true; resolve(); } };
        image.onload = () => { if (image.decode) image.decode().catch(() => {}).then(done); else done(); };
        image.onerror = done;
        setTimeout(done, 8000);
        image.src = url;
    });
}

function showClientHomeLatestPhoto(box, path, url, title) {
    const current = box.querySelector("img");
    if (url && current && current.dataset.path === path) {
        if (current.getAttribute("src") !== url) current.src = url;     // a renewed link, already downloaded
        if (current.alt !== title) current.alt = title;
    } else if (url) {
        const image = document.createElement("img");
        image.dataset.path = path;
        image.alt = title;
        image.src = url;
        box.replaceChildren(image);
    } else {
        box.replaceChildren();
    }
    box.style.display = url ? "block" : "none";
}

async function renderClientHomeLatestUpdate(version) {
    const targets = ["mobile-home-latest-update", "desktop-latest-update"].map(prefix => {
        const target = {};
        for (const key of ["empty", "content", "title", "meta", "photo", "note", "button"]) {
            target[key] = document.getElementById(`${prefix}-${key}`);
        }
        return target;
    }).filter(target => Object.values(target).every(Boolean));
    if (!targets.length) return;
    const userId = currentUser?.id;
    const stillCurrent = () => version === clientHomeRenderVersion && userId === currentUser?.id;

    try {
        const pick = await pickClientHomeLatestUpdate();
        let title, meta, note, path, open, buttonText;
        if (pick.kind === "boarding") {
            const boarding = pick.boarding;
            const stay = clientBoardingData.stays.find(s => s.id === boarding.stay_id);
            title = `${stay ? getClientBoardingPetNames(stay) : "Your pet"} · Boarding Update`;
            meta = `Shared ${clientBoardingTimestamp(boarding.published_at)}`;
            note = boarding.notes || "New photos and care updates from your pet’s stay.";
            path = pick.path;
            open = () => void openClientBoardingUpdates(boarding.stay_id);
            buttonText = "View Boarding Updates";
        } else if (pick.kind === "visit") {
            const { visit, report, walk } = pick;
            const names = getPetsForVisit(visit).map(p => p.name || "Pet").join(", ") || "Your Pet";
            title = `${names} · ${visit.service_name || visit.service_type || "Visit"}`;
            meta = visit.completed_at ? `Completed ${clientBoardingTimestamp(visit.completed_at)}` :
                `${clientBoardingDate(visit.visit_date)} · Visit Complete`;
            const summary = walk ? `🐾 Walk recorded · ${(Number(walk.distance_meters || 0) / 1609.344).toFixed(2)} mi · ${formatClientWalkDuration(walk.duration_seconds)}` : "";
            note = [report.notes, summary].filter(Boolean).join("\n\n") || "Your visit report is ready to view.";
            path = pick.path;
            open = () => void openClientHomeVisitReport(visit);
            buttonText = "View Visit Report";
        } else {
            if (!stillCurrent()) return;
            for (const target of targets) {
                target.empty.dataset.pisStatus = ""; target.empty.textContent = clientBoardingData.error ? "Updates are temporarily unavailable. Please try again." :
                    "Your latest visit or boarding update will appear here.";
                target.empty.style.display = "block";
                target.content.style.display = "none";
                target.button.onclick = null;
            }
            return;
        }

        // The photo already on screen stays put through a refresh (a new <img> with a newly signed
        // link made the phone download it again, and the box was blank until it arrived).
        const url = path ? await clientHomeLatestPhotoUrl(path) : null;
        if (!stillCurrent()) return;
        if (url && !targets.every(target => target.photo.querySelector("img")?.getAttribute("src") === url)) {
            await preloadClientHomeLatestPhoto(url);       // a different photo (or a renewed link) shows once it has arrived
            if (!stillCurrent()) return;
        }
        for (const target of targets) {
            target.title.textContent = title;
            target.meta.textContent = meta;
            target.note.textContent = note;
            target.note.style.whiteSpace = "pre-line";
            showClientHomeLatestPhoto(target.photo, path, url, title);
            target.button.innerHTML = `${escapeHtml(buttonText)} <span aria-hidden="true">→</span>`;
            target.button.onclick = open;
            target.empty.style.display = "none";
            target.content.style.display = "block";
        }
    } catch (error) {
        console.error("Latest update error:", error);
        if (!stillCurrent()) return;
        for (const target of targets) {
            target.empty.dataset.pisStatus = ""; target.empty.textContent = "Your latest update is temporarily unavailable. Please try again.";
            target.empty.style.display = "block";
            target.content.style.display = "none";
            target.button.onclick = null;
        }
    }
}

async function renderMobileHomeDashboard() {
    const version = ++clientHomeRenderVersion;
    await loadClientBoardingData();
    if (version !== clientHomeRenderVersion || !currentUser?.id) return;
    renderUpcomingCalendar();
    if (!activeClientVisitReportId) renderSelectedUpcomingServices();
    const get = id => document.getElementById(id);
    const greeting = get("mobile-home-greeting");
    const dateLabel = get("mobile-home-next-visit-date");
    const petsLabel = get("mobile-home-next-visit-pets");
    const serviceLabel = get("mobile-home-next-visit-service");
    const statusLabel = get("mobile-home-next-visit-status");
    const nextButton = get("mobile-home-next-visit-button");
    const list = get("mobile-home-upcoming-list");
    if (!greeting || !dateLabel || !petsLabel || !serviceLabel || !statusLabel || !nextButton || !list) return;

    const hour = new Date().getHours();
    const first = String(currentProfile?.full_name || "Client").trim().split(/\s+/)[0] || "there";
    greeting.textContent = `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}, ${first} 👋`;
    const today = getLocalDateString();
    const upcoming = currentVisits.filter(visit => visit.visit_date >= today &&
        !["cancelled", "completed"].includes(String(visit.status || "").trim().toLowerCase()) &&
        !(isClientBoardingService(visit) && getClientBoardingStay(visit)?.started_at))
        .sort((a, b) => String(a.visit_date).localeCompare(String(b.visit_date)) || compareClientVisits(a, b));
    const active = clientBoardingData.loaded ? clientBoardingData.stays.find(s => s.status === "active") : null;
    const eyebrow = get("mobile-home-next-visit-card")?.querySelector(".mobile-home-card-eyebrow");
    if (eyebrow) eyebrow.textContent = active ? "Current Boarding" : "Next Visit";

    if (active) {
        dateLabel.textContent = `${clientBoardingDate(active.dropoff_date)} → ${clientBoardingDate(active.pickup_date)}`;
        petsLabel.textContent = getClientBoardingPetNames(active);
        serviceLabel.textContent = "Photos and care updates throughout your pet’s stay.";
        statusLabel.textContent = "Boarding with us";
        statusLabel.style.display = "inline-flex";
        nextButton.style.display = "flex";
        nextButton.innerHTML = 'View Boarding Updates <span aria-hidden="true">→</span>';
        nextButton.onclick = () => void openClientBoardingUpdates(active.id);
    } else if (upcoming[0]) {
        const visit = upcoming[0];
        const date = parseLocalDate(visit.visit_date).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
        dateLabel.textContent = visit.time_window ? `${date} · ${visit.time_window}` : date;
        petsLabel.textContent = getPetsForVisit(visit).map(p => p.name || "Pet").join(", ") || "Your Pet";
        serviceLabel.textContent = visit.service_name || visit.service_type || "Service";
        statusLabel.textContent = getClientVisitStatusLabel(visit, getClientVisitProgressInfo(visit));
        statusLabel.style.display = "inline-flex";
        nextButton.style.display = "flex";
        nextButton.innerHTML = 'View Visit <span aria-hidden="true">→</span>';
        nextButton.onclick = () => openClientServiceDate(visit);
    } else {
        dateLabel.textContent = "No upcoming visit";
        petsLabel.textContent = "You're all caught up";
        serviceLabel.textContent = "Your next scheduled service will appear here.";
        statusLabel.style.display = "none";
        nextButton.style.display = "none";
        nextButton.onclick = null;
    }

    list.innerHTML = "";
    if (!upcoming.length) list.innerHTML = '<div class="mobile-home-empty-state"><span>Upcoming services will appear here.</span></div>';
    for (const visit of upcoming.slice(0, 3)) {
        const date = parseLocalDate(visit.visit_date);
        const names = getPetsForVisit(visit).map(p => p.name || "Pet").join(", ") || "Your Pet";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mobile-home-upcoming-item";
        button.innerHTML = `<span class="mobile-home-upcoming-date"><span class="mobile-home-upcoming-month">${escapeHtml(date.toLocaleDateString("en-US", { month: "short" }))}</span>
            <span class="mobile-home-upcoming-day">${date.getDate()}</span></span>
            <span class="mobile-home-upcoming-info"><strong>${escapeHtml(`${names} · ${visit.service_name || visit.service_type || "Service"}`)}</strong>
            <span>${escapeHtml(visit.time_window || "Scheduled visit")}</span></span><span class="mobile-home-upcoming-chevron" aria-hidden="true">›</span>`;
        button.onclick = () => openClientServiceDate(visit);
        list.appendChild(button);
    }
    await renderClientHomeLatestUpdate(version);
    if (version === clientHomeRenderVersion) await openClientBoardingNotificationLink();
    if (version === clientHomeRenderVersion && typeof openClientSitNotificationLink === "function") {
        await openClientSitNotificationLink();
    }
}

// ========================================
// MOBILE HOME QUICK ACTIONS
// ========================================

document
    .getElementById(
        "mobile-home-book-service-button"
    )
    ?.addEventListener(
        "click",
        async () => {

            await handleMobileAppTab(
                "services"
            );


            window.setTimeout(
                () => {

                    document
                        .getElementById(
                            "request-walk-button"
                        )
                        ?.click();

                },
                100
            );

        }
    );


document
    .getElementById(
        "mobile-home-message-button"
    )
    ?.addEventListener(
        "click",
        () => {

            handleMobileAppTab(
                "messages"
            );

        }
    );


document
    .getElementById(
        "mobile-home-view-services-button"
    )
    ?.addEventListener(
        "click",
        () => {

            handleMobileAppTab(
                "services"
            );

        }
    );


// ========================================
// SET MOBILE APP SCREEN
// ========================================

function setMobileAppScreen(
    screen
) {

    // ========================================
    // REMOVE EXISTING MOBILE SCREEN STATE
    // ========================================

    document.body.classList.remove(
        "mobile-app-screen-home",
        "mobile-app-screen-services",
        "mobile-app-screen-pets",
        "mobile-app-screen-profile"
    );


    // ========================================
    // APPLY REQUESTED MOBILE SCREEN
    // ========================================

    document.body.classList.add(
        `mobile-app-screen-${screen}`
    );


    // ========================================
    // REFRESH HOME WHEN OPENED
    // ========================================

    if (
        screen ===
        "home"
    ) {

        renderMobileHomeDashboard();

    }

}

// ========================================
// RESET MOBILE SCREEN SCROLL
// ========================================

function resetMobileAppScroll() {

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}


// ========================================
// HANDLE MOBILE APP TAB
// ========================================

async function handleMobileAppTab(
    tab
) {

    // ========================================
    // MOBILE ONLY
    // ========================================

    if (
        !mobileAppNavigationQuery.matches
    ) {

        return;

    }


    // ========================================
    // CLOSE REQUEST SERVICE
    // WHEN LEAVING SERVICES
    // ========================================

    if (
        tab !==
        "services"
    ) {

        bookingSection.style.display =
            "none";

    }


    // ========================================
    // HOME
    // ========================================

    if (
        tab ===
        "home"
    ) {

        closeClientMessaging();


        setMobileAppScreen(
            "home"
        );


        setActiveMobileAppTab(
            "home"
        );


        resetMobileAppScroll();


        return;

    }


    // ========================================
    // SERVICES
    // ========================================

    if (
        tab ===
        "services"
    ) {

        closeClientMessaging();


        setMobileAppScreen(
            "services"
        );


        setActiveMobileAppTab(
            "services"
        );


        resetMobileAppScroll();


        return;

    }


    // ========================================
    // PETS
    // ========================================

    if (
        tab ===
        "pets"
    ) {

        closeClientMessaging();


        setMobileAppScreen(
            "pets"
        );


        setActiveMobileAppTab(
            "pets"
        );


        resetMobileAppScroll();


        return;

    }


    // ========================================
    // MESSAGES
    // ========================================

    if (
        tab ===
        "messages"
    ) {

        setActiveMobileAppTab(
            "messages"
        );


        await openClientMessaging();


        return;

    }


    // ========================================
    // PROFILE
    // ========================================

    if (
        tab ===
        "profile"
    ) {

        closeClientMessaging();


        setMobileAppScreen(
            "profile"
        );


        setActiveMobileAppTab(
            "profile"
        );


        resetMobileAppScroll();

    }

}


// ========================================
// MOBILE APP NAVIGATION EVENTS
// ========================================

mobileAppNavigation
    ?.addEventListener(
        "click",
        event => {

            const button =
                event.target.closest(
                    "[data-client-app-tab]"
                );


            if (!button) {
                return;
            }


            const tab =
                button.dataset
                    .clientAppTab;


            handleMobileAppTab(
                tab
            );

        }
    );


// ========================================
// RESET MOBILE TAB WHEN MESSAGE DRAWER CLOSES
// ========================================

document
    .getElementById(
        "client-message-close"
    )
    ?.addEventListener(
        "click",
        () => {

            if (
                mobileAppNavigationQuery.matches
            ) {

                setActiveMobileAppTab(
                    "home"
                );

            }

        }
    );

// ========================================
// CLIENT NOTIFICATION CENTER
// ========================================

const clientNotificationCenterButton =
    document.getElementById(
        "client-notification-center-button"
    );


const clientNotificationPanel =
    document.getElementById(
        "client-notification-panel"
    );


const clientNotificationList =
    document.getElementById(
        "client-notification-list"
    );


const clientNotificationUnreadBadge =
    document.getElementById(
        "client-notification-unread-badge"
    );


const clientNotificationMarkAllRead =
    document.getElementById(
        "client-notification-mark-all-read"
    );


const clientNotificationClearAll =
    document.getElementById(
        "client-notification-clear-all"
    );


let currentClientNotifications =
    [];


// ========================================
// NOTIFICATION ICON
// ========================================

function getClientNotificationIcon(
    notificationType
) {


    const type =
        String(
            notificationType ||
            ""
        )
            .trim()
            .toLowerCase();


    if (
        type ===
        "visit_started"
    ) {

        return "🐾";

    }


    if (
        type ===
        "visit_completed"
    ) {

        return "✅";

    }


    if (
        type ===
        "visit_report"
    ) {

        return "📋";

    }


    if (
        type ===
        "booking_confirmed" ||
        type ===
        "booking_updated"
    ) {

        return "📅";

    }


    if (
        type ===
        "cancellation_update"
    ) {

        return "💳";

    }


    if (
        type ===
        "client_message"
    ) {

        return "💬";

    }


    return "🔔";

}


// ========================================
// FORMAT NOTIFICATION TIME
// ========================================

function formatClientNotificationTime(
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


    const now =
        new Date();


    const differenceMs =
        Math.max(
            0,
            now.getTime() -
            date.getTime()
        );


    const differenceMinutes =
        Math.floor(
            differenceMs /
            60000
        );


    if (
        differenceMinutes <
        1
    ) {

        return "Just now";

    }


    if (
        differenceMinutes <
        60
    ) {

        return `${differenceMinutes} min ago`;

    }


    const differenceHours =
        Math.floor(
            differenceMinutes /
            60
        );


    if (
        differenceHours <
        24
    ) {

        return `${differenceHours} ${
            differenceHours ===
            1
                ? "hour"
                : "hours"
        } ago`;

    }


    const differenceDays =
        Math.floor(
            differenceHours /
            24
        );


    if (
        differenceDays ===
        1
    ) {

        return "Yesterday";

    }


    if (
        differenceDays <
        7
    ) {

        return `${differenceDays} days ago`;

    }


    return date
        .toLocaleDateString(
            "en-US",
            {
                month:
                    "short",

                day:
                    "numeric"
            }
        );

}


// ========================================
// UPDATE NOTIFICATION BADGE
// ========================================

function updateClientNotificationBadge() {


    if (
        !clientNotificationUnreadBadge
    ) {

        return;

    }


    const unreadCount =
        currentClientNotifications
            .filter(
                notification =>
                    !notification.read_at
            )
            .length;


    if (
        unreadCount <=
        0
    ) {

        clientNotificationUnreadBadge.hidden =
            true;

        clientNotificationUnreadBadge.textContent =
            "0";


        return;

    }


    clientNotificationUnreadBadge.textContent =
        unreadCount >
        99
            ? "99+"
            : String(
                unreadCount
            );


    clientNotificationUnreadBadge.hidden =
        false;

}


// ========================================
// RENDER NOTIFICATION CENTER
// ========================================

function renderClientNotifications() {


    if (
        !clientNotificationList
    ) {

        return;

    }


    updateClientNotificationBadge();


    if (
        currentClientNotifications.length ===
        0
    ) {

        clientNotificationList.innerHTML = `

            <div class="client-notification-empty">

                <span
                    class="client-notification-empty-icon"
                    aria-hidden="true"
                >
                    🔔
                </span>

                <strong>
                    You're all caught up
                </strong>

                <p>
                    New pet care updates will appear here.
                </p>

            </div>

        `;


        return;

    }


    clientNotificationList.innerHTML =
        currentClientNotifications
            .map(
                notification => {


                    const unread =
                        !notification.read_at;


                    const icon =
                        getClientNotificationIcon(
                            notification.notification_type
                        );


                    return `

                        <div
                            class="client-notification-item ${
                                unread
                                    ? "is-unread"
                                    : ""
                            }"
                            data-client-notification-id="${notification.id}"
                            data-client-notification-url="${escapeHtml(
                                notification.action_url ||
                                ""
                            )}"
                            role="button"
                            tabindex="0"
                        >

                            <span
                                class="client-notification-item-icon"
                                aria-hidden="true"
                            >
                                ${icon}
                            </span>


                            <div class="client-notification-item-copy">

                                <div class="client-notification-item-title">

                                    ${
                                        unread
                                            ? `
                                                <span
                                                    class="client-notification-unread-dot"
                                                    aria-hidden="true"
                                                ></span>
                                            `
                                            : ""
                                    }

                                    <span>
                                        ${escapeHtml(
                                            notification.title ||
                                            "Notification"
                                        )}
                                    </span>

                                </div>


                                <p class="client-notification-item-message">
                                    ${escapeHtml(
                                        notification.message ||
                                        ""
                                    )}
                                </p>


                                <span class="client-notification-item-time">
                                    ${escapeHtml(
                                        formatClientNotificationTime(
                                            notification.created_at
                                        )
                                    )}
                                </span>

                            </div>


                            <button
                                type="button"
                                class="client-notification-dismiss"
                                data-client-notification-dismiss="${notification.id}"
                                aria-label="Clear notification"
                                title="Clear notification"
                            >
                                ×
                            </button>

                        </div>

                    `;

                }
            )
            .join("");

}


// ========================================
// LOAD CLIENT NOTIFICATIONS
// ========================================

async function loadClientNotifications() {


    if (
        !currentUser?.id
    ) {

        return;

    }


    try {


        const {
            data,
            error
        } =
            await supabaseClient
                .from(
                    "client_notifications"
                )
                .select(
                    `
                        id,
                        notification_type,
                        title,
                        message,
                        action_url,
                        entity_type,
                        entity_id,
                        read_at,
                        created_at
                    `
                )
                .eq(
                    "client_id",
                    currentUser.id
                )
                .is(
                    "dismissed_at",
                    null
                )
                .order(
                    "created_at",
                    {
                        ascending:
                            false
                    }
                )
                .limit(
                    50
                );


        if (
            error
        ) {

            throw error;

        }


        currentClientNotifications =
            data ||
            [];


        renderClientNotifications();


    } catch (
        error
    ) {


        console.error(
            "Client notification load error:",
            error
        );

    }

}


// ========================================
// OPEN NOTIFICATION CENTER
// ========================================

async function openClientNotificationCenter() {


    if (
        !clientNotificationPanel ||
        !clientNotificationCenterButton
    ) {

        return;

    }


    await loadClientNotifications();


    clientNotificationPanel.hidden =
        false;


    clientNotificationCenterButton.setAttribute(
        "aria-expanded",
        "true"
    );

}


// ========================================
// CLOSE NOTIFICATION CENTER
// ========================================

function closeClientNotificationCenter() {


    if (
        !clientNotificationPanel ||
        !clientNotificationCenterButton
    ) {

        return;

    }


    clientNotificationPanel.hidden =
        true;


    clientNotificationCenterButton.setAttribute(
        "aria-expanded",
        "false"
    );

}


// ========================================
// TOGGLE NOTIFICATION CENTER
// ========================================

async function toggleClientNotificationCenter() {


    if (
        !clientNotificationPanel
    ) {

        return;

    }


    if (
        clientNotificationPanel.hidden
    ) {

        await openClientNotificationCenter();

        return;

    }


    closeClientNotificationCenter();

}

// ========================================
// MARK ONE NOTIFICATION READ
// ========================================

async function markClientNotificationRead(
    notificationId
) {


    if (
        !currentUser?.id ||
        !notificationId
    ) {

        return false;

    }


    const {
        error
    } =
        await supabaseClient
            .from(
                "client_notifications"
            )
            .update({
                read_at:
                    new Date()
                        .toISOString()
            })
            .eq(
                "id",
                notificationId
            )
            .eq(
                "client_id",
                currentUser.id
            )
            .is(
                "read_at",
                null
            );


    if (
        error
    ) {

        console.error(
            "Notification read update error:",
            error
        );


        return false;

    }


    const notification =
        currentClientNotifications
            .find(
                item =>
                    Number(
                        item.id
                    ) ===
                    Number(
                        notificationId
                    )
            );


    if (
        notification &&
        !notification.read_at
    ) {

        notification.read_at =
            new Date()
                .toISOString();

    }


    renderClientNotifications();


    return true;

}

// ========================================
// MARK ALL NOTIFICATIONS READ
// ========================================

async function markAllClientNotificationsRead() {


    if (
        !currentUser?.id
    ) {

        return;

    }


    const readAt =
        new Date()
            .toISOString();


    const {
        error
    } =
        await supabaseClient
            .from(
                "client_notifications"
            )
            .update({
                read_at:
                    readAt
            })
            .eq(
                "client_id",
                currentUser.id
            )
            .is(
                "dismissed_at",
                null
            )
            .is(
                "read_at",
                null
            );


    if (
        error
    ) {

        console.error(
            "Mark all notifications read error:",
            error
        );


        return;

    }


    currentClientNotifications =
        currentClientNotifications
            .map(
                notification => ({

                    ...notification,

                    read_at:
                        notification.read_at ||
                        readAt

                })
            );


    renderClientNotifications();

}

// ========================================
// DISMISS ONE NOTIFICATION
// ========================================

async function dismissClientNotification(
    notificationId
) {


    if (
        !currentUser?.id ||
        !notificationId
    ) {

        return;

    }


    const dismissedAt =
        new Date()
            .toISOString();


    const {
        error
    } =
        await supabaseClient
            .from(
                "client_notifications"
            )
            .update({
                dismissed_at:
                    dismissedAt,

                read_at:
                    dismissedAt
            })
            .eq(
                "id",
                notificationId
            )
            .eq(
                "client_id",
                currentUser.id
            );


    if (
        error
    ) {

        console.error(
            "Notification dismiss error:",
            error
        );


        return;

    }


    currentClientNotifications =
        currentClientNotifications
            .filter(
                notification =>
                    Number(
                        notification.id
                    ) !==
                    Number(
                        notificationId
                    )
            );


    renderClientNotifications();

}

// ========================================
// CLEAR ALL NOTIFICATIONS
// ========================================

async function clearAllClientNotifications() {


    if (
        !currentUser?.id ||
        currentClientNotifications.length ===
        0
    ) {

        return;

    }


    const dismissedAt =
        new Date()
            .toISOString();


    const {
        error
    } =
        await supabaseClient
            .from(
                "client_notifications"
            )
            .update({
                dismissed_at:
                    dismissedAt,

                read_at:
                    dismissedAt
            })
            .eq(
                "client_id",
                currentUser.id
            )
            .is(
                "dismissed_at",
                null
            );


    if (
        error
    ) {

        console.error(
            "Clear notifications error:",
            error
        );


        return;

    }


    currentClientNotifications =
        [];


    renderClientNotifications();

}

// ========================================
// CLIENT LIVE WALK TIMER
// ========================================

let clientLiveWalkTimerInterval =
    null;


// ========================================
// UPDATE LIVE WALK TIMERS
// ========================================

function updateClientLiveWalkTimers() {

    document
        .querySelectorAll(
            ".client-live-walk-summary"
        )
        .forEach(
            element => {

                const startedAt =
                    element.dataset
                        .liveWalkStartedAt;


                const distanceMeters =
                    Number(
                        element.dataset
                            .liveWalkDistanceMeters ||
                        0
                    );


                if (
                    !startedAt
                ) {

                    return;

                }


                const startDate =
                    new Date(
                        startedAt
                    );


                const elapsedMilliseconds =
                    Date.now() -
                    startDate.getTime();


                if (
                    !Number.isFinite(
                        elapsedMilliseconds
                    ) ||
                    elapsedMilliseconds <
                        0
                ) {

                    return;

                }


                const elapsedMinutes =
                    Math.floor(
                        elapsedMilliseconds /
                        60000
                    );


                const distanceMiles =
                    (
                        distanceMeters /
                        1609.344
                    ).toFixed(
                        2
                    );


                element.textContent =
                    `${elapsedMinutes} ${
                        elapsedMinutes === 1
                            ? "minute"
                            : "minutes"
                    } · ${distanceMiles} mi`;

            }
        );

}


// ========================================
// START LIVE WALK TIMER
// ========================================

function startClientLiveWalkTimer() {

    if (
        clientLiveWalkTimerInterval
    ) {

        return;

    }


    updateClientLiveWalkTimers();


    clientLiveWalkTimerInterval =
        window.setInterval(
            updateClientLiveWalkTimers,
            1000
        );

}


// ========================================
// CLIENT LIVE WALK DATA
// ========================================

let currentClientLiveWalks =
    new Map();


// ========================================
// REFRESH CLIENT LIVE WALKS
// ========================================

async function refreshClientLiveWalks() {

    if (
        !currentUser?.id
    ) {

        return;

    }


    const visitIds =
        currentVisits
            .filter(
                visit => {

                    const status =
                        String(
                            visit.status ||
                            ""
                        )
                            .trim()
                            .toLowerCase();


                    return (
                        status !==
                            "cancelled" &&
                        status !==
                            "completed"
                    );

                }
            )
            .map(
                visit =>
                    Number(
                        visit.id
                    )
            )
            .filter(
                Number.isFinite
            );


    if (
        visitIds.length ===
        0
    ) {

        currentClientLiveWalks =
            new Map();


        return;

    }


    const {
        data,
        error
    } =
        await supabaseClient
            .from(
                "visit_walks"
            )
            .select(
                "id, visit_id, status, started_at, ended_at, duration_seconds, distance_meters, updated_at"
            )
            .in(
                "visit_id",
                visitIds
            )
            .eq(
                "status",
                "in_progress"
            );


    if (
        error
    ) {

        console.error(
            "Client live walk refresh error:",
            error
        );


        return;

    }


    currentClientLiveWalks =
        new Map(
            (
                data ||
                []
            ).map(
                walk => [
                    Number(
                        walk.visit_id
                    ),
                    walk
                ]
            )
        );

}

// ========================================
// CLIENT WALK REALTIME
// ========================================

let clientWalkRealtimeChannel =
    null;


let clientWalkRealtimeRefreshTimer =
    null;


// ========================================
// SCHEDULE CLIENT WALK REFRESH
// ========================================

function scheduleClientWalkRealtimeRefresh() {

    if (
        clientWalkRealtimeRefreshTimer
    ) {

        window.clearTimeout(
            clientWalkRealtimeRefreshTimer
        );

    }


    clientWalkRealtimeRefreshTimer =
        window.setTimeout(
            async () => {

                clientWalkRealtimeRefreshTimer =
                    null;


                await refreshClientLiveWalks();


                renderSelectedUpcomingServices();

                renderMobileHomeDashboard();


                console.log(
                    "Client walk data refreshed from Realtime."
                );

            },
            300
        );

}


// ========================================
// SUBSCRIBE TO CLIENT WALK REALTIME
// ========================================

function subscribeToClientWalkRealtime() {

    if (
        !currentUser?.id ||
        clientWalkRealtimeChannel
    ) {

        return;

    }


    clientWalkRealtimeChannel =
        supabaseClient
            .channel(
                `client-walks-${currentUser.id}`
            )
            .on(
                "postgres_changes",
                {
                    event:
                        "*",

                    schema:
                        "public",

                    table:
                        "visit_walks"
                },
                () => {

                    scheduleClientWalkRealtimeRefresh();

                }
            )
            .subscribe(
                status => {

                    console.log(
                        "Client walk Realtime:",
                        status
                    );

                }
            );

}

// ========================================
// CLIENT VISIT REALTIME
// ========================================

// ========================================
// CLIENT VISIT REALTIME
// ========================================

let clientVisitRealtimeChannel =
    null;


let clientVisitRealtimeRefreshTimer =
    null;


// ========================================
// SCHEDULE CLIENT VISIT REFRESH
// ========================================

function scheduleClientVisitRealtimeRefresh() {

    if (
        clientVisitRealtimeRefreshTimer
    ) {

        window.clearTimeout(
            clientVisitRealtimeRefreshTimer
        );

    }


    clientVisitRealtimeRefreshTimer =
        window.setTimeout(
            async () => {

                clientVisitRealtimeRefreshTimer =
                    null;


                await refreshUpcomingVisits();


                console.log(
                    "Client visits refreshed from Realtime."
                );

            },
            300
        );

}


// ========================================
// SUBSCRIBE TO CLIENT VISITS
// ========================================

function subscribeToClientVisitRealtime() {

    if (
        !currentUser?.id ||
        clientVisitRealtimeChannel
    ) {

        return;

    }


    clientVisitRealtimeChannel =
        supabaseClient
            .channel(
                `client-visits-${currentUser.id}`
            )
            .on(
                "postgres_changes",
                {
                    event:
                        "*",

                    schema:
                        "public",

                    table:
                        "visits",

                    filter:
                        `client_id=eq.${currentUser.id}`
                },
                () => {

                    scheduleClientVisitRealtimeRefresh();

                }
            )
            .subscribe(
                status => {

                    console.log(
                        "Client visit Realtime:",
                        status
                    );

                }
            );

}

// ========================================
// REALTIME CLIENT NOTIFICATIONS
// ========================================

let clientNotificationRealtimeChannel =
    null;


// ========================================
// REFRESH DATA FOR NEW NOTIFICATION
// ========================================

function isClientBoardingNotification(type) {
    return ["client_boarding_update", "client_boarding_started", "client_boarding_completed"]
        .includes(String(type || "").trim().toLowerCase());
}

let clientBoardingNotificationLinkBusy = false;
let clientBoardingNotificationLinkAttempt = "";

async function openClientBoardingNotificationLink() {
    if (!currentUser?.id || !clientBoardingData.loaded ||
        clientBoardingData.userId !== currentUser.id || clientBoardingNotificationLinkBusy) return;
    const url = new URL(window.location.href);
    const stayId = url.searchParams.get("boarding_stay");
    if (!stayId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stayId)) return;
    const attempt = `${currentUser.id}:${stayId}`;
    if (clientBoardingNotificationLinkAttempt === attempt) return;
    clientBoardingNotificationLinkBusy = true;
    clientBoardingNotificationLinkAttempt = attempt;
    try {
                closeClientNotificationCenter();
        closeClientMessaging();
        const night = typeof window.findClientBoardingNightVisit === "function" ? window.findClientBoardingNightVisit(stayId) : null;
        if (!(night && typeof window.openClientVisitScreen === "function" && window.openClientVisitScreen(night))) {
            await openClientBoardingUpdates(stayId);
        }
        if ((night || clientBoardingViewer?.stay.id === stayId) &&
            new URL(window.location.href).searchParams.get("boarding_stay") === stayId) {
            const cleaned = new URL(window.location.href);
            cleaned.searchParams.delete("boarding_stay");
            window.history.replaceState(window.history.state, "", cleaned.toString());
        }
    } finally {
        clientBoardingNotificationLinkBusy = false;
    }
}



async function refreshClientDataForNotification(
    notification
) {

    if (
        !notification
    ) {

        return;

    }


    const notificationType =
        String(
            notification.notification_type ||
            ""
        );


    if (isClientBoardingNotification(notificationType)) {
        await loadClientBoardingData(true);
        await renderMobileHomeDashboard();
        return;
    }

    // ========================================
    // VISIT / BOOKING / REPORT UPDATES
    // ========================================

    if (
        notificationType ===
            "visit_started" ||
        notificationType ===
            "visit_completed" ||
        notificationType ===
            "client_visit_completed" ||
        notificationType ===
            "visit_report" ||
        notificationType ===
            "client_visit_report" ||
        notificationType ===
            "booking_confirmed" ||
        notificationType ===
            "client_booking_confirmed" ||
        notificationType ===
            "booking_updated" ||
        notificationType ===
            "client_booking_updated"
    ) {

        await refreshUpcomingVisits();

    }


    // ========================================
    // CANCELLATION / ACCOUNT CREDIT
    // ========================================

    if (
        notificationType ===
            "cancellation_update" ||
        notificationType ===
            "client_cancellation_update"
    ) {

        await refreshUpcomingVisits();

        await renderAccountCredit();

    }

}

// ========================================
// ADD REALTIME NOTIFICATION
// ========================================

async function addRealtimeClientNotification(
    notification
) {

    if (
        !notification ||
        !currentUser?.id
    ) {

        return;

    }


    if (
        notification.client_id !==
        currentUser.id
    ) {

        return;

    }


    if (
        notification.dismissed_at
    ) {

        return;

    }


    const alreadyExists =
        currentClientNotifications
            .some(
                existingNotification =>
                    Number(
                        existingNotification.id
                    ) ===
                    Number(
                        notification.id
                    )
            );


    if (
        alreadyExists
    ) {

        return;

    }


    currentClientNotifications.unshift(
        notification
    );


    currentClientNotifications =
        currentClientNotifications.slice(
            0,
            50
        );


    renderClientNotifications();


    await refreshClientDataForNotification(
        notification
    );

}


// ========================================
// SUBSCRIBE TO REALTIME NOTIFICATIONS
// ========================================

function subscribeToClientNotifications() {

    if (
        !currentUser?.id ||
        clientNotificationRealtimeChannel
    ) {

        return;

    }


    clientNotificationRealtimeChannel =
        supabaseClient
            .channel(
                `client-notifications-${currentUser.id}`
            )
            .on(
                "postgres_changes",
                {
                    event:
                        "INSERT",

                    schema:
                        "public",

                    table:
                        "client_notifications",

                    filter:
                        `client_id=eq.${currentUser.id}`
                },
                async payload => {

                    await addRealtimeClientNotification(
                        payload.new
                    );

                }
            )
            .subscribe(
                status => {

                    console.log(
                        "Client notification realtime:",
                        status
                    );

                }
            );

}

// ========================================
// NOTIFICATION CENTER EVENTS
// ========================================

clientNotificationCenterButton
    ?.addEventListener(
        "click",
        async event => {


            event.stopPropagation();


            await toggleClientNotificationCenter();

        }
    );


clientNotificationPanel
    ?.addEventListener(
        "click",
        event => {

            event.stopPropagation();

        }
    );


clientNotificationMarkAllRead
    ?.addEventListener(
        "click",
        async () => {

            await markAllClientNotificationsRead();

        }
    );


clientNotificationClearAll
    ?.addEventListener(
        "click",
        async () => {

            await clearAllClientNotifications();

        }
    );


// ========================================
// HANDLE NOTIFICATION ACTION
// ========================================

async function handleClientNotificationAction(
    notificationId
) {


    const notification =
        currentClientNotifications
            .find(
                item =>
                    Number(
                        item.id
                    ) ===
                    Number(
                        notificationId
                    )
            );


    if (
        !notification
    ) {

        return;

    }


    const notificationType =
        String(
            notification.notification_type ||
            ""
        )
            .trim()
            .toLowerCase();


    const entityType =
        String(
            notification.entity_type ||
            ""
        )
            .trim()
            .toLowerCase();


    const entityId =
        Number(
            notification.entity_id
        );


    closeClientNotificationCenter();

    if (notificationType === "client_sit_update" && typeof openClientSitUpdates === "function") {
        closeClientMessaging();
        await openClientSitUpdates(notification.metadata?.visit_id || notification.entity_id);
        return;
    }

    if (isClientBoardingNotification(notificationType) || entityType === "boarding_stay") {
        const stayId = String(notification.metadata?.boarding_stay_id || notification.entity_id || "");
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stayId)) {
            (window.pisNotice || window.alert)("This boarding notification is missing its stay. Please open Boarding Updates from your calendar.");
            return;
        }
        closeClientMessaging();
        await openClientBoardingUpdates(stayId);
        return;
    }

    // ========================================
    // CANCELLATION / ACCOUNT CREDIT
    // ========================================
    
    if (
        notificationType ===
            "cancellation_update" ||
        notificationType ===
            "client_cancellation_update"
    ) {
    
    
        // ========================================
        // REFRESH ACCOUNT CREDIT
        // ========================================
    
        await renderAccountCredit();
    
    
        // ========================================
        // MOBILE — OPEN PROFILE
        // ========================================
    
        if (
            window.matchMedia(
                "(max-width: 700px)"
            ).matches
        ) {
    
            await handleMobileAppTab(
                "profile"
            );
    
        }
    
    
        // ========================================
        // SCROLL TO ACCOUNT CREDIT
        // ========================================
    
        window.setTimeout(
            () => {
    
    
                const creditCard =
                    document.getElementById(
                        "household-credit-card"
                    );
    
    
                const profileSection =
                    document.getElementById(
                        "household-section"
                    );
    
    
                (
                    creditCard &&
                    creditCard.style.display !==
                        "none"
                        ? creditCard
                        : profileSection
                )
                    ?.scrollIntoView({
                        behavior:
                            "smooth",
    
                        block:
                            "center"
                    });
    
    
            },
            140
        );
    
    
        return;
    
    }
    
    
    // ========================================
    // VISIT / BOOKING NOTIFICATIONS
    // ========================================
    
    if (
        entityType ===
            "visit" &&
        entityId
    ) {
    
    
        const visit =
            currentVisits.find(
                item =>
                    Number(
                        item.id
                    ) ===
                    entityId
            );
    
    
        if (
            visit
        ) {
    
    
            selectedUpcomingDate =
                visit.visit_date;
    
    
            const visitDate =
                parseLocalDate(
                    visit.visit_date
                );
    
    
            upcomingCalendarYear =
                visitDate.getFullYear();
    
    
            upcomingCalendarMonth =
                visitDate.getMonth();
    
    
            renderUpcomingCalendar();
    
            renderSelectedUpcomingServices();
    
    
            // ========================================
            // MOBILE — OPEN REAL SERVICES SCREEN
            // ========================================
    
            if (
                window.matchMedia(
                    "(max-width: 700px)"
                ).matches
            ) {
    
                await handleMobileAppTab(
                    "services"
                );
    
            }
    
    
            // ========================================
            // VISIT REPORT READY
            // ========================================
    
            if (
                notificationType ===
                    "visit_report" ||
                notificationType ===
                    "client_visit_report"
            ) {
    
    
                window.setTimeout(
                    async () => {
    
    
                        const reportButton =
                            document.querySelector(
                                `[data-client-visit-report-open="${entityId}"]`
                            );
    
    
                        if (
                            reportButton
                        ) {
    
    
                            await toggleClientVisitReport(
                                entityId,
                                reportButton
                            );
    
    
                            window.setTimeout(
                                () => {
    
    
                                    const reportMount =
                                        document.getElementById(
                                            `client-visit-report-${entityId}`
                                        );
    
    
                                    (
                                        reportMount ||
                                        reportButton
                                    )
                                        ?.scrollIntoView({
                                            behavior:
                                                "smooth",
    
                                            block:
                                                "center"
                                        });
    
    
                                },
                                150
                            );
    
    
                            return;
    
                        }
    
    
                        document
                            .getElementById(
                                "services-section"
                            )
                            ?.scrollIntoView({
                                behavior:
                                    "smooth",
    
                                block:
                                    "start"
                            });
    
    
                    },
                    220
                );
    
    
                return;
    
            }
    
    
            // ========================================
            // BOOKING CONFIRMED / UPDATED
            // ========================================
    
            if (
                notificationType ===
                    "booking_confirmed" ||
                notificationType ===
                    "client_booking_confirmed" ||
                notificationType ===
                    "booking_updated" ||
                notificationType ===
                    "client_booking_updated"
            ) {
    
    
                window.setTimeout(
                    () => {
    
    
                        const visitElement =
                            document.querySelector(
                                `[data-client-visit-id="${entityId}"]`
                            );
    
    
                        (
                            visitElement ||
                            document.getElementById(
                                "selected-upcoming-services"
                            )
                        )
                            ?.scrollIntoView({
                                behavior:
                                    "smooth",
    
                                block:
                                    "center"
                            });
    
    
                    },
                    140
                );
    
    
                return;
    
            }
    
    
            // ========================================
            // STANDARD VISIT NOTIFICATION
            // ========================================
    
            window.setTimeout(
                () => {
    
    
                    const visitElement =
                        document.querySelector(
                            `[data-client-visit-id="${entityId}"]`
                        );
    
    
                    (
                        visitElement ||
                        document.getElementById(
                            "selected-upcoming-services"
                        )
                    )
                        ?.scrollIntoView({
                            behavior:
                                "smooth",
    
                            block:
                                "center"
                        });
    
    
                },
                120
            );
    
    
            return;
    
        }
    
    }
    
    
    // ========================================
    // BOOKING FALLBACK
    // ========================================
    //
    // If a booking notification doesn't contain
    // a visit entity for some reason, still take
    // the client to Services instead of doing
    // nothing.
    // ========================================
    
    if (
        notificationType ===
            "booking_confirmed" ||
        notificationType ===
            "client_booking_confirmed" ||
        notificationType ===
            "booking_updated" ||
        notificationType ===
            "client_booking_updated"
    ) {
    
    
        if (
            window.matchMedia(
                "(max-width: 700px)"
            ).matches
        ) {
    
            await handleMobileAppTab(
                "services"
            );
    
        }
    
    
        window.setTimeout(
            () => {
    
    
                document
                    .getElementById(
                        "services-section"
                    )
                    ?.scrollIntoView({
                        behavior:
                            "smooth",
    
                        block:
                            "start"
                    });
    
    
            },
            120
        );
    
    
        return;
    
    }
    
    
    // ========================================
    // MESSAGE NOTIFICATIONS
    // ========================================

    if (
        notificationType ===
        "client_message"
    ) {


        if (
            window.matchMedia(
                "(max-width: 700px)"
            ).matches
        ) {

            setActiveMobileAppTab(
                "messages"
            );

        }


        window.setTimeout(
            () => {

                document
                    .getElementById(
                        "client-message-launcher"
                    )
                    ?.click();

            },
            120
        );


        return;

    }


    // ========================================
    // BOOKING / CANCELLATION NOTIFICATIONS
    // ========================================

    if (
        notificationType ===
            "booking_confirmed" ||
        notificationType ===
            "booking_updated" ||
        notificationType ===
            "cancellation_update"
    ) {


        if (
            window.matchMedia(
                "(max-width: 700px)"
            ).matches
        ) {

            setActiveMobileAppTab(
                "services"
            );

        }


        window.setTimeout(
            () => {

                document
                    .getElementById(
                        "services-section"
                    )
                    ?.scrollIntoView({
                        behavior:
                            "smooth",

                        block:
                            "start"
                    });

            },
            80
        );


        return;

    }


    // ========================================
    // DEFAULT
    // ========================================

    window.scrollTo({
        top:
            0,

        behavior:
            "smooth"
    });

}


// ========================================
// NOTIFICATION LIST CLICK
// ========================================

clientNotificationList
    ?.addEventListener(
        "click",
        async event => {


            const dismissButton =
                event.target.closest(
                    "[data-client-notification-dismiss]"
                );


            if (
                dismissButton
            ) {


                const notificationId =
                    Number(
                        dismissButton.dataset
                            .clientNotificationDismiss
                    );


                await dismissClientNotification(
                    notificationId
                );


                return;

            }


            const notificationItem =
                event.target.closest(
                    "[data-client-notification-id]"
                );


            if (
                !notificationItem
            ) {

                return;

            }


            const notificationId =
                Number(
                    notificationItem.dataset
                        .clientNotificationId
                );


            await markClientNotificationRead(
                notificationId
            );


            await handleClientNotificationAction(
                notificationId
            );

        }
    );


// ========================================
// CLOSE NOTIFICATIONS OUTSIDE PANEL
// ========================================

document
    .addEventListener(
        "click",
        event => {


            if (
                clientNotificationPanel?.hidden
            ) {

                return;

            }


            if (
                event.target.closest(
                    ".client-notification-center"
                )
            ) {

                return;

            }


            closeClientNotificationCenter();

        }
    );


// ========================================
// CLOSE NOTIFICATIONS WITH ESCAPE
// ========================================

document
    .addEventListener(
        "keydown",
        event => {


            if (
                event.key ===
                "Escape"
            ) {

                closeClientNotificationCenter();

            }

        }
    );

// ========================================
// PUSH NOTIFICATIONS
// ========================================

const VAPID_PUBLIC_KEY =
    "BJMZyLb__6L55n-7l1SB3H97mQDGkUXiudH4X9EQMjqO2Do7jIGtS9Gu-gxkIZ5sMxrfLsCo5EaWpGb6kRi5_DA";


const pushNotificationCard =
    document.getElementById(
        "push-notification-card"
    );


const enablePushNotificationsButton =
    document.getElementById(
        "enable-push-notifications"
    );


const pushNotificationStatus =
    document.getElementById(
        "push-notification-status"
    );


// ========================================
// UPDATE PUSH STATUS
// ========================================

function setPushNotificationStatus(
    message
) {

    if (
        !pushNotificationStatus
    ) {

        return;

    }


    pushNotificationStatus.textContent =
        message || "";

}


// ========================================
// DETECT PUSH SUPPORT
// ========================================

function browserSupportsPushNotifications() {

    return (
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
    );

}


// ========================================
// CONVERT BASE64URL TO UINT8ARRAY
// ========================================

function urlBase64ToUint8Array(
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
// SAVE PUSH SUBSCRIPTION
// ========================================

async function savePushSubscription(
    subscription
) {

    if (
        !currentUser?.id
    ) {

        throw new Error(
            "No authenticated user is available."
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
            "Push subscription information is incomplete."
        );

    }


    const {
        data,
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

        console.error(
            "Push subscription claim error:",
            error
        );


        throw error;

    }


    console.log(
        "Push subscription claimed for current user:",
        {
            userId:
                currentUser.id,

            result:
                data
        }
    );

}


// ========================================
// CREATE OR RESTORE PUSH SUBSCRIPTION
// ========================================

async function ensurePushSubscription() {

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

        const applicationServerKey =
            urlBase64ToUint8Array(
                VAPID_PUBLIC_KEY
            );


        subscription =
            await registration
                .pushManager
                .subscribe(
                    {
                        userVisibleOnly:
                            true,

                        applicationServerKey
                    }
                );

    }


    await savePushSubscription(
        subscription
    );


    return subscription;

}


// ========================================
// MOBILE PUSH AVAILABILITY
// ========================================

function isMobileDeviceForPush() {

    if (
        navigator.userAgentData
            ?.mobile ===
        true
    ) {

        return true;

    }


    if (
        /Android|iPhone|iPad|iPod|Mobile/i
            .test(
                navigator.userAgent
            )
    ) {

        return true;

    }


    if (
        navigator.platform ===
            "MacIntel" &&
        navigator.maxTouchPoints >
            1
    ) {

        return true;

    }


    return false;

}


function isInstalledPawsInStridePWA() {

    return (
        window.matchMedia(
            "(display-mode: standalone)"
        ).matches ||
        window.navigator.standalone ===
            true
    );

}

function shouldUseMobilePushNotifications() {

    if (isPawsInStrideNativeApp()) {
        return true;
    }

    return (
        isMobileDeviceForPush() &&
        isInstalledPawsInStridePWA()
    );

}


// ========================================
// PUSH SETTINGS CARD VISIBILITY
// ========================================

function updateClientPushSettingsCardVisibility() {

    const pushSettingsCard =
        document.getElementById(
            "client-push-settings-card"
        );


    if (
        !pushSettingsCard
    ) {

        return;

    }


const isMobileDevice =
        isMobileDeviceForPush();

    // The Android app counts as installed.
    const isInstalledPWA =
        isInstalledPawsInStridePWA() ||
        isPawsInStrideNativeApp();


    const shouldShowPushSettings =
        !isMobileDevice ||
        isInstalledPWA;


    pushSettingsCard.hidden =
        !shouldShowPushSettings;

}

// ========================================
// UPDATE PUSH NOTIFICATION UI
// ========================================
// ========================================
// ANDROID APP (NATIVE PUSH)
// ========================================
//
// Inside the Android app, notifications come through the phone
// (Firebase), not the browser. native-push.js provides
// window.PisNativePush; these helpers drive the settings card.
// ========================================

function isPawsInStrideNativeApp() {
    return Boolean(
        window.Capacitor?.isNativePlatform?.()
    );
}

async function updateNativePushNotificationUI() {
    if (!enablePushNotificationsButton || !pushNotificationStatus) return;
    if (!window.PisNativePush) {
        enablePushNotificationsButton.disabled = true;
        enablePushNotificationsButton.textContent = "Not Available";
        setPushNotificationStatus("Notifications aren't set up in this version of the app yet.");
        return;
    }
    const status = await window.PisNativePush.status();
    if (status === "granted") {
        enablePushNotificationsButton.disabled = true;
        enablePushNotificationsButton.textContent = "Notifications Enabled";
        setPushNotificationStatus("Push notifications are enabled on this phone.");
        return;
    }
    if (status === "denied") {
        enablePushNotificationsButton.disabled = true;
        enablePushNotificationsButton.textContent = "Notifications Blocked";
        setPushNotificationStatus("Notifications are turned off for Paws in Stride. Turn them on in your phone's Settings > Apps > Paws in Stride > Notifications.");
        return;
    }
    enablePushNotificationsButton.disabled = false;
    enablePushNotificationsButton.textContent = "Enable Notifications";
    setPushNotificationStatus("Enable alerts for visit updates, messages, reports, and booking activity.");
}

// Refresh the card when the phone finishes registering.
window.addEventListener("pis-native-push-change", () => {
    void updatePushNotificationUI();
});

async function enableNativePushNotifications() {
    if (!enablePushNotificationsButton || !window.PisNativePush) return;
    enablePushNotificationsButton.disabled = true;
    enablePushNotificationsButton.textContent = "Enabling...";
    try {
        await window.PisNativePush.enable();
    } catch (error) {
        console.error("Native push setup error:", error);
    }
    await updateNativePushNotificationUI();
}

async function updatePushNotificationUI() {

    if (isPawsInStrideNativeApp()) {
        return updateNativePushNotificationUI();
    }


    if (
        !enablePushNotificationsButton ||
        !pushNotificationStatus
    ) {

        return;

    }


    // ========================================
    // PUSH NOT SUPPORTED
    // ========================================

    if (
        !browserSupportsPushNotifications()
    ) {

        enablePushNotificationsButton.disabled =
            true;

        enablePushNotificationsButton.textContent =
            "Not Supported";

        setPushNotificationStatus(
            "Push notifications are not supported on this device or browser."
        );


        return;

    }


    // ========================================
    // PERMISSION GRANTED
    // ========================================

    if (
        Notification.permission ===
        "granted"
    ) {

        try {

            await ensurePushSubscription();


            enablePushNotificationsButton.disabled =
                true;

            enablePushNotificationsButton.textContent =
                "Notifications Enabled";


            setPushNotificationStatus(
                "Push notifications are enabled on this device."
            );

        }
        catch (
            error
        ) {

            console.error(
                "Existing push subscription setup error:",
                error
            );


            enablePushNotificationsButton.disabled =
                false;

            enablePushNotificationsButton.textContent =
                "Finish Notification Setup";


            setPushNotificationStatus(
                "Notifications are allowed, but this device still needs to finish registration."
            );

        }


        return;

    }


    // ========================================
    // PERMISSION BLOCKED
    // ========================================

    if (
        Notification.permission ===
        "denied"
    ) {

        enablePushNotificationsButton.disabled =
            true;

        enablePushNotificationsButton.textContent =
            "Notifications Blocked";


        setPushNotificationStatus(
            "Notifications are currently blocked for Paws in Stride on this device."
        );


        return;

    }


    // ========================================
    // PERMISSION NOT YET REQUESTED
    // ========================================

    enablePushNotificationsButton.disabled =
        false;

    enablePushNotificationsButton.textContent =
        "Enable Notifications";


    if (
        shouldUseMobilePushNotifications()
    ) {

        setPushNotificationStatus(
            "Enable alerts for visit updates, messages, reports, and booking activity."
        );

    } else {

        setPushNotificationStatus(
            "Enable browser notifications on this device."
        );

    }

}

// ========================================
// REQUEST NOTIFICATION PERMISSION
// ========================================

async function enablePushNotifications() {

    if (isPawsInStrideNativeApp()) {
        return enableNativePushNotifications();
    }


    if (
        !enablePushNotificationsButton
    ) {

        return;

    }


    if (
        !browserSupportsPushNotifications()
    ) {

        return;

    }


    enablePushNotificationsButton.disabled =
        true;

    enablePushNotificationsButton.textContent =
        "Enabling...";


    try {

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

            await updatePushNotificationUI();


            return;

        }


        const subscription =
            await ensurePushSubscription();


        console.log(
            "Push subscription ready:",
            subscription.endpoint
        );


        await updatePushNotificationUI();

    }
    catch (
        error
    ) {

        console.error(
            "Push notification setup error:",
            error
        );


        enablePushNotificationsButton.disabled =
            false;

        enablePushNotificationsButton.textContent =
            "Enable Notifications";


        setPushNotificationStatus(
            "We couldn't finish setting up notifications on this device."
        );

    }

}

// ========================================
// CLIENT NOTIFICATION PREFERENCES
// ========================================

const clientPushPreferenceInputs =
    Array.from(
        document.querySelectorAll(
            "[data-client-push-preference]"
        )
    );


const DEFAULT_CLIENT_NOTIFICATION_PREFERENCES = {

    visit_started:
        true,

    visit_completed:
        true,

    visit_reports:
        true,

    messages:
        true,

    booking_updates:
        true,

    cancellations:
        true

};


const CLIENT_NOTIFICATION_PREFERENCE_KEYS =
    new Set(
        Object.keys(
            DEFAULT_CLIENT_NOTIFICATION_PREFERENCES
        )
    );


// ========================================
// DISABLE / ENABLE PREFERENCE INPUTS
// ========================================

function setClientNotificationPreferenceInputsDisabled(
    disabled
) {

    clientPushPreferenceInputs.forEach(
        input => {

            input.disabled =
                Boolean(
                    disabled
                );

        }
    );

}


// ========================================
// RENDER CLIENT NOTIFICATION PREFERENCES
// ========================================

function renderClientNotificationPreferences(
    preferences
) {

    clientPushPreferenceInputs.forEach(
        input => {

            const preferenceKey =
                input.dataset
                    .clientPushPreference;


            if (
                !CLIENT_NOTIFICATION_PREFERENCE_KEYS.has(
                    preferenceKey
                )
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


// ========================================
// LOAD CLIENT NOTIFICATION PREFERENCES
// ========================================

async function loadClientNotificationPreferences(background = false) {

    if (
        !currentUser?.id
    ) {

        return;

    }


    setClientNotificationPreferenceInputsDisabled(
        true
    );


    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .from(
                    "client_notification_preferences"
                )
                .select(
                    [
                        "user_id",
                        "visit_started",
                        "visit_completed",
                        "visit_reports",
                        "messages",
                        "booking_updates",
                        "cancellations"
                    ].join(",")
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


        // ========================================
        // CREATE DEFAULT ROW WHEN MISSING
        // ========================================

        if (
            !data
        ) {

            const defaultRow = {

                user_id:
                    currentUser.id,

                ...DEFAULT_CLIENT_NOTIFICATION_PREFERENCES

            };


            const {
                data:
                    createdPreferences,

                error:
                    createError
            } =
                await supabaseClient
                    .from(
                        "client_notification_preferences"
                    )
                    .insert(
                        defaultRow
                    )
                    .select(
                        [
                            "user_id",
                            "visit_started",
                            "visit_completed",
                            "visit_reports",
                            "messages",
                            "booking_updates",
                            "cancellations"
                        ].join(",")
                    )
                    .single();


            if (
                createError
            ) {

                throw createError;

            }


            if (background && window.PawsLiveSync?.deferForms('#client-notifications-modal', 'client_notification_preferences')) return;
            renderClientNotificationPreferences(
                createdPreferences
            );


            return;

        }


        if (background && window.PawsLiveSync?.deferForms('#client-notifications-modal', 'client_notification_preferences')) return;
        renderClientNotificationPreferences(
            data
        );

    }
    catch (
        error
    ) {

        console.error(
            "Client notification preferences load error:",
            error
        );

    }
    finally {

        setClientNotificationPreferenceInputsDisabled(
            false
        );

    }

}

// ========================================
// SAVE CLIENT NOTIFICATION PREFERENCE
// ========================================

async function saveClientNotificationPreference(
    input
) {

    if (
        !currentUser?.id ||
        !input
    ) {

        return;

    }


    const preferenceKey =
        input.dataset
            .clientPushPreference;


    if (
        !CLIENT_NOTIFICATION_PREFERENCE_KEYS.has(
            preferenceKey
        )
    ) {

        return;

    }


    const newValue =
        Boolean(
            input.checked
        );


    const previousValue =
        !newValue;


    input.disabled =
        true;


    try {

        const {
            error
        } =
            await supabaseClient
                .from(
                    "client_notification_preferences"
                )
                .update(
                    {
                        [preferenceKey]:
                            newValue,

                        updated_at:
                            new Date()
                                .toISOString()
                    }
                )
                .eq(
                    "user_id",
                    currentUser.id
                );


        if (
            error
        ) {

            throw error;

        }


        console.log(
            "Client notification preference saved:",
            {
                preference:
                    preferenceKey,

                enabled:
                    newValue
            }
        );

    }
    catch (
        error
    ) {

        console.error(
            "Client notification preference save error:",
            error
        );


        input.checked =
            previousValue;

    }
    finally {

        input.disabled =
            false;

    }

}

// ========================================
// PREFERENCE CHANGE LISTENERS
// ========================================

clientPushPreferenceInputs.forEach(
    input => {

        input.addEventListener(
            "change",
            () => {

                saveClientNotificationPreference(
                    input
                );

            }
        );

    }
);

// ========================================
// LOAD PREFERENCES WHEN SETTINGS OPEN
// ========================================

clientNotificationsToggle
    ?.addEventListener(
        "click",
        () => {

            loadClientNotificationPreferences();

        }
    );

// ========================================
// PUSH NOTIFICATION BUTTON
// ========================================

updateClientPushSettingsCardVisibility();


if (
    enablePushNotificationsButton
) {

    enablePushNotificationsButton
        .addEventListener(
            "click",
            enablePushNotifications
        );


    updatePushNotificationUI();

}

// ========================================
// MOBILE PWA NOTIFICATION SETTINGS
// ========================================
//
// Push notification settings are now opened
// manually from the Profile screen.
//
// Do not automatically open the notification
// settings modal when the PWA launches.
// ========================================


// ========================================
// PWA SERVICE WORKER
// ========================================

async function registerPawsInStrideServiceWorker() {

    // The Android app ships its own files; no service worker needed.
    if (isPawsInStrideNativeApp()) {
        return;
    }


    if (
        !(
            "serviceWorker" in navigator
        )
    ) {

        console.log(
            "Service workers are not supported in this browser."
        );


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
            "Paws in Stride service worker registered:",
            registration.scope
        );

    }
    catch (error) {

        console.error(
            "Paws in Stride service worker registration failed:",
            error
        );

    }

}

window.addEventListener(
    "load",
    () => {

        registerPawsInStrideServiceWorker();

    }
);

// ========================================
// WATCH MESSAGE BADGE
// ========================================

const clientMessageBadgeObserver =
    new MutationObserver(
        syncClientNavigationMessageBadge
    );


const clientMessageBadge =
    document.getElementById(
        "client-message-unread-badge"
    );


if (clientMessageBadge) {

    clientMessageBadgeObserver.observe(
        clientMessageBadge,
        {

            childList:
                true,

            attributes:
                true,

            characterData:
                true,

            subtree:
                true

        }
    );

    syncClientNavigationMessageBadge();

}

// ========================================
// PET WALK STATS
// ========================================
//
// Paste this entire block at the BOTTOM of
// portal.js.
//
// It reads from data the portal already loads
// (currentPets, currentVisits, currentVisitPets)
// plus two extra queries:
//
// - visit_walks   (completed GPS walks)
// - visit_photos  (visit photo counts)
//
// Nothing new needs to be entered per pet.
// ========================================


// ========================================
// DISTANCE MILESTONES
// ========================================
//
// Measure your own local loops in Google Maps
// and add them here. The biggest milestone the
// pet has passed at least once is used, as long
// as the count stays reasonable.
// ========================================

const PET_STAT_MILESTONES = [

    {
        single: "a football field",
        plural: "football fields",
        miles: 0.057
    },

    {
        single: "a lap around a running track",
        plural: "laps around a running track",
        miles: 0.25
    },

    {
        single: "a lap around Toyota Stadium",
        plural: "laps around Toyota Stadium",
        miles: 0.5
    },

    {
        single: "a lap around Frisco Commons",
        plural: "laps around Frisco Commons Park",
        miles: 1.1
    },

    {
        single: "the trip to downtown Dallas",
        plural: "trips to downtown Dallas",
        miles: 27
    },

    {
        single: "a lap around the city of Frisco",
        plural: "laps around the city of Frisco",
        miles: 34
    }

];


const METERS_PER_MILE =
    1609.344;


// ========================================
// PET STATS STATE
// ========================================

let currentPetStats =
    new Map();


// ========================================
// WALKING SERVICE CHECK
// ========================================

function isWalkingServiceVisit(
    visit
) {

    const serviceType =
        String(
            visit?.service_type ||
            ""
        )
            .trim()
            .toLowerCase()
            .replace(
                /_/g,
                " "
            );


    const serviceName =
        String(
            visit?.service_name ||
            ""
        )
            .trim()
            .toLowerCase();


    return (
        serviceType ===
            "dog walking" ||
        serviceName.startsWith(
            "dog walking"
        )
    );

}


// ========================================
// COMPLETED VISIT CHECK
// ========================================

function isCompletedVisit(
    visit
) {

    const status =
        String(
            visit?.status ||
            ""
        )
            .trim()
            .toLowerCase();


    return (
        status ===
            "completed" ||
        Boolean(
            visit?.completed_at
        )
    );

}


// ========================================
// LOAD PET STATS
// ========================================

async function loadPetStats() {

    // The new numbers are built aside and swapped in at the end, so the pet page never has a
    // moment without them (no blink while they reload). A failed reload keeps the last ones.
    const nextPetStats =
        new Map();


    if (
        !currentUser?.id ||
        currentPets.length === 0
    ) {

        currentPetStats =
            nextPetStats;

        return;

    }


    // ========================================
    // COMPLETED VISITS ONLY
    // ========================================

    const completedVisits =
        currentVisits.filter(
            isCompletedVisit
        );


    if (
        completedVisits.length === 0
    ) {

        currentPetStats =
            nextPetStats;

        return;

    }


    const completedVisitIds =
        completedVisits.map(
            visit =>
                Number(
                    visit.id
                )
        );


    // ========================================
    // LOAD WALKS + PHOTOS
    // ========================================

    let walkRows =
        [];


    let photoRows =
        [];


    try {

        const [
            walkResult,
            photoResult
        ] =
            await Promise.all([

                supabaseClient
                    .from(
                        "visit_walks"
                    )
                    .select(
                        "id, visit_id, status, duration_seconds, distance_meters, ended_at"
                    )
                    .in(
                        "visit_id",
                        completedVisitIds
                    )
                    .eq(
                        "status",
                        "completed"
                    ),

                supabaseClient
                    .from(
                        "visit_photos"
                    )
                    .select(
                        "id, visit_id, photo_type"
                    )
                    .in(
                        "visit_id",
                        completedVisitIds
                    )
                    .eq(
                        "photo_type",
                        "visit"
                    )

            ]);


        if (
            walkResult.error
        ) {

            throw walkResult.error;

        }


        if (
            photoResult.error
        ) {

            throw photoResult.error;

        }


        walkRows =
            walkResult.data ||
            [];


        photoRows =
            photoResult.data ||
            [];

    }
    catch (
        error
    ) {

        console.error(
            "Pet stats load error:",
            error
        );


        return;

    }


    // ========================================
    // INDEX VISITS
    // ========================================

    const visitsById =
        new Map(
            completedVisits.map(
                visit => [
                    Number(
                        visit.id
                    ),
                    visit
                ]
            )
        );


    const walksByVisitId =
        new Map(
            walkRows.map(
                walk => [
                    Number(
                        walk.visit_id
                    ),
                    walk
                ]
            )
        );


    const photoCountByVisitId =
        new Map();


    photoRows.forEach(
        photo => {

            const visitId =
                Number(
                    photo.visit_id
                );


            photoCountByVisitId.set(
                visitId,
                (
                    photoCountByVisitId.get(
                        visitId
                    ) || 0
                ) + 1
            );

        }
    );


    // ========================================
    // CURRENT MONTH
    // ========================================

    const now =
        new Date();


    const monthPrefix =
        `${now.getFullYear()}-${String(
            now.getMonth() + 1
        ).padStart(2, "0")}`;


    // ========================================
    // BUILD STATS PER PET
    // ========================================

    currentPets.forEach(
        pet => {

            const petId =
                Number(
                    pet.id
                );


            const petVisitIds =
                currentVisitPets
                    .filter(
                        relation =>
                            Number(
                                relation.pet_id
                            ) === petId
                    )
                    .map(
                        relation =>
                            Number(
                                relation.visit_id
                            )
                    );


            // ========================================
            // LEGACY SINGLE-PET VISITS
            // ========================================

            completedVisits.forEach(
                visit => {

                    if (
                        Number(
                            visit.pet_id
                        ) === petId &&
                        !petVisitIds.includes(
                            Number(
                                visit.id
                            )
                        )
                    ) {

                        petVisitIds.push(
                            Number(
                                visit.id
                            )
                        );

                    }

                }
            );


            let walkCount =
                0;

            let walksThisMonth =
                0;

            let totalMeters =
                0;

            let totalSeconds =
                0;

            let photoCount =
                0;

            let longestWalk =
                null;


            petVisitIds.forEach(
                visitId => {

                    const visit =
                        visitsById.get(
                            visitId
                        );


                    if (
                        !visit
                    ) {

                        return;

                    }


                    photoCount +=
                        photoCountByVisitId.get(
                            visitId
                        ) || 0;


                    const walk =
                        walksByVisitId.get(
                            visitId
                        );


                    if (
                        !walk ||
                        !isWalkingServiceVisit(
                            visit
                        )
                    ) {

                        return;

                    }


                    walkCount += 1;


                    const meters =
                        Number(
                            walk.distance_meters ||
                            0
                        );


                    const seconds =
                        Number(
                            walk.duration_seconds ||
                            0
                        );


                    totalMeters +=
                        meters;


                    totalSeconds +=
                        seconds;


                    if (
                        String(
                            visit.visit_date ||
                            ""
                        ).startsWith(
                            monthPrefix
                        )
                    ) {

                        walksThisMonth += 1;

                    }


                    if (
                        !longestWalk ||
                        meters >
                            longestWalk.meters
                    ) {

                        longestWalk = {

                            meters,

                            visitDate:
                                visit.visit_date

                        };

                    }

                }
            );


            nextPetStats.set(
                petId,
                {

                    walkCount,

                    walksThisMonth,

                    miles:
                        totalMeters /
                        METERS_PER_MILE,

                    hours:
                        totalSeconds /
                        3600,

                    photoCount,

                    longestWalk,

                    hasVisits:
                        petVisitIds.some(
                            visitId =>
                                visitsById.has(
                                    visitId
                                )
                        )

                }
            );

        }
    );


    currentPetStats =
        nextPetStats;

    console.log(
        "Pet stats loaded:",
        currentPetStats.size
    );

}


// ========================================
// GET PET STATS
// ========================================

function getPetStats(
    petId
) {

    return (
        currentPetStats.get(
            Number(
                petId
            )
        ) ||
        null
    );

}


// ========================================
// MILESTONE LINE
// ========================================

function getPetMilestoneText(
    totalMiles
) {

    const miles =
        Number(
            totalMiles ||
            0
        );


    const reached =
        PET_STAT_MILESTONES.filter(
            milestone =>
                miles /
                    milestone.miles >=
                1
        );


    if (
        reached.length === 0
    ) {

        return "";

    }


    const milestone =
        reached
            .slice()
            .reverse()
            .find(
                item =>
                    miles /
                        item.miles <=
                    25
            ) ||
        reached[0];


    const count =
        Math.floor(
            miles /
            milestone.miles
        );


    if (
        count === 1
    ) {

        return `That's ${milestone.single} — done!`;

    }


    return `That's ${count} ${milestone.plural}.`;

}


// ========================================
// STAT FORMATTERS
// ========================================

function formatPetStatMiles(
    miles
) {

    const value =
        Number(
            miles ||
            0
        );


    return value >= 100
        ? String(
            Math.round(
                value
            )
        )
        : value.toFixed(
            1
        );

}


function formatPetStatHours(
    hours
) {

    const value =
        Number(
            hours ||
            0
        );


    if (
        value < 1
    ) {

        return `${Math.max(
            1,
            Math.round(
                value * 60
            )
        )}m`;

    }


    return `${Math.round(
        value
    )}h`;

}


function formatPetStatDate(
    dateString
) {

    if (
        !dateString
    ) {

        return "";

    }


    return parseLocalDate(
        dateString
    ).toLocaleDateString(
        "en-US",
        {
            month: "short",
            day: "numeric"
        }
    );

}


// ========================================
// BUILD PET STATS HTML
// ========================================
//
// Returns an empty string when the pet has no
// recorded walks, so drop-in, pet sitting, and
// boarding pets simply don't show this block.
// ========================================

function buildPetStatsHtml(
    pet
) {

    const stats =
        getPetStats(
            pet?.id
        );


    if (
        !stats ||
        stats.walkCount === 0
    ) {

        return "";

    }


    const milestoneText =
        getPetMilestoneText(
            stats.miles
        );


    const longestWalkText =
        stats.longestWalk

            ? `${formatPetStatMiles(
                stats.longestWalk.meters /
                METERS_PER_MILE
            )} mi &nbsp;·&nbsp; ${escapeHtml(
                formatPetStatDate(
                    stats.longestWalk.visitDate
                )
            )}`

            : "—";


    return `

        <div class="pet-stats-block">


            <div class="pet-stats-heading">

                <span class="pet-stats-label">
                    Walk Stats
                </span>

                <span class="pet-stats-scope">
                    All time
                </span>

            </div>


            <div class="pet-stats-tiles">

                <div class="pet-stats-tile">

                    <strong>
                        ${stats.walkCount}
                    </strong>

                    <span>
                        Walks
                    </span>

                </div>


                <div class="pet-stats-tile">

                    <strong>
                        ${formatPetStatMiles(
                            stats.miles
                        )}
                    </strong>

                    <span>
                        Miles
                    </span>

                </div>


                <div class="pet-stats-tile">

                    <strong>
                        ${formatPetStatHours(
                            stats.hours
                        )}
                    </strong>

                    <span>
                        Together
                    </span>

                </div>

            </div>


            ${
                milestoneText

                    ? `
                        <div class="pet-stats-milestone">

                            <span
                                class="pet-stats-milestone-icon"
                                aria-hidden="true"
                            >
                                🐾
                            </span>

                            <span>
                                ${escapeHtml(
                                    milestoneText
                                )}
                            </span>

                        </div>
                    `

                    : ""
            }


            <div class="pet-stats-records">

                <div class="pet-stats-record">

                    <span>
                        Walks this month
                    </span>

                    <strong>
                        ${stats.walksThisMonth}
                    </strong>

                </div>


                <div class="pet-stats-record">

                    <span>
                        Longest walk
                    </span>

                    <strong>
                        ${longestWalkText}
                    </strong>

                </div>


                <div class="pet-stats-record">

                    <span>
                        Photos received
                    </span>

                    <strong>
                        ${stats.photoCount}
                    </strong>

                </div>

            </div>


        </div>

    `;

}

// ========================================
// DESKTOP SECTION NAVIGATION
// ========================================
//
// Paste this block at the BOTTOM of portal.js,
// below the pet stats block.
//
// Desktop (1024px and up) shows one section at
// a time from the sidebar, the same way the
// mobile tabs already work.
//
// Mobile behaviour is untouched: every function
// here exits immediately below 1024px.
// ========================================


const desktopLayoutQuery =
    window.matchMedia(
        "(min-width: 1024px)"
    );


const DESKTOP_SCREENS = [
    "home",
    "services",
    "pets",
    "profile"
];


let activeDesktopScreen =
    "home";


// ========================================
// SET DESKTOP SCREEN
// ========================================

function setDesktopScreen(
    screen
) {

    if (
        !DESKTOP_SCREENS.includes(
            screen
        )
    ) {

        return;

    }


    activeDesktopScreen =
        screen;


    DESKTOP_SCREENS.forEach(
        name => {

            document.body.classList.toggle(
                `desktop-screen-${name}`,
                name === screen
            );

        }
    );


    // ========================================
    // SIDEBAR ACTIVE STATE
    // ========================================

    document
        .querySelectorAll(
            "[data-client-desktop-tab]"
        )
        .forEach(
            button => {

                const isActive =
                    button.dataset
                        .clientDesktopTab ===
                    screen;


                button.classList.toggle(
                    "is-active",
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


    // ========================================
    // CLOSE REQUEST SERVICE WHEN LEAVING
    // ========================================

    if (
        screen !== "services" &&
        bookingSection
    ) {

        bookingSection.style.display =
            "none";

    }


    // ========================================
    // REFRESH HOME CONTENT
    // ========================================

    if (
        screen === "home"
    ) {

        renderMobileHomeDashboard();

    }


    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}


// ========================================
// SIDEBAR CLICKS
// ========================================

document
    .getElementById(
        "client-desktop-sidebar"
    )
    ?.addEventListener(
        "click",
        event => {

            const button =
                event.target.closest(
                    "[data-client-desktop-tab]"
                );


            if (
                !button
            ) {

                return;

            }


            closeClientMessaging();


            setDesktopScreen(
                button.dataset
                    .clientDesktopTab
            );

        }
    );


// ========================================
// SIDEBAR CLIENT DETAILS
// ========================================

function updateDesktopSidebarClient() {

    const nameElement =
        document.getElementById(
            "client-desktop-sidebar-name"
        );


    const creditElement =
        document.getElementById(
            "client-desktop-sidebar-credit"
        );


    if (
        nameElement
    ) {

        nameElement.textContent =
            currentProfile?.full_name ||
            "Client";

    }


    if (
        creditElement
    ) {

        const creditText =
            document.getElementById(
                "household-display-credit"
            )?.textContent ||
            "";


        const creditCardVisible =
            document.getElementById(
                "household-credit-card"
            )?.style.display !==
            "none";


        creditElement.textContent =
            creditCardVisible &&
            creditText

                ? `Account credit ${creditText}`

                : "";

    }

}


// ========================================
// ROUTE EXISTING TAB CALLS TO DESKTOP
// ========================================
//
// handleMobileAppTab() is already called from
// the notification center, the Home quick
// actions, and the latest update card.
//
// On desktop those calls previously did
// nothing. This wrapper sends them to the
// matching desktop screen instead, so every
// existing link keeps working.
// ========================================

const originalHandleMobileAppTab =
    handleMobileAppTab;


handleMobileAppTab =
    async function (
        tab
    ) {

        if (
            !desktopLayoutQuery.matches
        ) {

            return originalHandleMobileAppTab(
                tab
            );

        }


        if (
            tab === "messages"
        ) {

            await openClientMessaging();


            return;

        }


        setDesktopScreen(
            tab
        );

    };


// ========================================
// REQUEST SERVICE OPENS THE SERVICES SCREEN
// ========================================

document
    .getElementById(
        "request-walk-button"
    )
    ?.addEventListener(
        "click",
        () => {

            if (
                !desktopLayoutQuery.matches
            ) {

                return;

            }


            setDesktopScreen(
                "services"
            );

        }
    );


// ========================================
// KEEP SCREENS TIDY ACROSS BREAKPOINTS
// ========================================

function syncDesktopLayoutState() {

    if (
        desktopLayoutQuery.matches
    ) {

        setDesktopScreen(
            activeDesktopScreen
        );


        updateDesktopSidebarClient();


        return;

    }


    // ========================================
    // LEAVING DESKTOP — DROP THE CLASSES
    // ========================================

    DESKTOP_SCREENS.forEach(
        name => {

            document.body.classList.remove(
                `desktop-screen-${name}`
            );

        }
    );


    // ========================================
    // HAND BACK TO THE MOBILE APP SCREENS
    // ========================================
    //
    // Without this the body has no screen class
    // at all below 1024px, so every section
    // renders at once.
    // ========================================

    const hasMobileScreen =
        [
            "home",
            "services",
            "pets",
            "profile"
        ].some(
            name =>
                document.body.classList.contains(
                    `mobile-app-screen-${name}`
                )
        );


    if (
        !hasMobileScreen &&
        mobileAppNavigationQuery.matches
    ) {

        setMobileAppScreen(
            "home"
        );


        setActiveMobileAppTab(
            "home"
        );

    }

}

desktopLayoutQuery.addEventListener(
    "change",
    syncDesktopLayoutState
);


// ========================================
// START ON HOME
// ========================================

window.setTimeout(
    syncDesktopLayoutState,
    0
);


window.addEventListener(
    "load",
    syncDesktopLayoutState
);

// ========================================
// VISIT PHOTO THUMBNAILS
// ========================================
//
// Paste this block at the BOTTOM of portal.js.
//
// The photo grid in a visit report loads the
// 400px thumbnail (~20 KB) instead of the
// 1600px display photo (~250 KB).
//
// Tapping a photo still opens the full-size
// version in the lightbox.
//
// Photos uploaded before thumbnails existed
// fall back to the full-size file, so nothing
// breaks for older visits.
// ========================================


// ========================================
// THUMBNAIL STORAGE PATH
// ========================================
//
//   12/visit-abc123.jpg
//   12/visit-abc123-thumb.jpg
//
// Same rule the admin upload uses, so the two
// always agree.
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
// SIGNED THUMBNAIL URL
// ========================================

async function getVisitPhotoThumbUrl(storagePath) {

    if (!storagePath) {
        return null;
    }

    try {

        const { data, error } =
            await supabaseClient.storage
                .from(VISIT_MEDIA_BUCKET)
                .createSignedUrl(
                    getVisitPhotoThumbPath(storagePath),
                    3600
                );

        if (error || !data?.signedUrl) {
            return null;
        }

        const thumbnailLoads = await new Promise(resolve => {

            const image = new Image();
            let settled = false;

            const finish = success => {

                if (settled) {
                    return;
                }

                settled = true;

                clearTimeout(timeout);

                image.onload = null;
                image.onerror = null;

                resolve(success);
            };

            const timeout = setTimeout(
                () => finish(false),
                5000
            );

            image.onload = () => finish(
                image.naturalWidth > 0
            );

            image.onerror = () => finish(false);

            image.src = data.signedUrl;
        });

        // Returning null lets the existing caller
        // request the original photo instead.
        return thumbnailLoads
            ? data.signedUrl
            : null;

    } catch (error) {

        console.warn(
            "Visit photo thumbnail URL error:",
            error
        );

        return null;
    }
}

// ========================================
// ADD THUMBNAIL URLS TO PHOTOS
// ========================================
//
// Takes the photo rows that already carry
// signed_url and adds thumb_url to each.
// ========================================

async function attachVisitPhotoThumbUrls(
    photos
) {

    const list =
        Array.isArray(
            photos
        )

            ? photos

            : [];


    if (
        list.length ===
        0
    ) {

        return list;

    }


    return Promise.all(
        list.map(
            async photo => {


                const thumbUrl =
                    await getVisitPhotoThumbUrl(
                        photo.storage_path
                    );


                return {

                    ...photo,

                    thumb_url:
                        thumbUrl

                };

            }
        )
    );

}

// ========================================
// ONE LINK PER VISIT PHOTO
// ========================================
//
// A visit photo keeps the link it was given for 50 minutes (links last an hour). Asking for a new link each time
// made every refresh look like new photos: the pet cards were rebuilt and every preview loaded and flashed again.
// A photo whose link didn't work is asked for again next time.
// ========================================
const visitPhotoLinks = new Map();
function reuseVisitPhotoLink(kind, ask) {
    return function (storagePath) {
        if (!storagePath) return ask(storagePath);
        const key = `${kind}|${storagePath}`;
        const kept = visitPhotoLinks.get(key);
        if (kept && Date.now() - kept.at < 50 * 60 * 1000) return kept.link;
        const link = Promise.resolve(ask(storagePath)).then(url => {
            if (!url && visitPhotoLinks.get(key)?.link === link) visitPhotoLinks.delete(key);
            return url;
        }, error => {
            if (visitPhotoLinks.get(key)?.link === link) visitPhotoLinks.delete(key);
            throw error;
        });
        visitPhotoLinks.set(key, { at: Date.now(), link });
        return link;
    };
}
getVisitPhotoThumbUrl = reuseVisitPhotoLink("thumb", getVisitPhotoThumbUrl);
getVisitPhotoFullUrl = reuseVisitPhotoLink("full", getVisitPhotoFullUrl);

// ========================================
// PET PHOTO GALLERY
// ========================================
//
// Paste this entire block at the BOTTOM of
// portal.js, below the thumbnail block.
//
// Adds:
//
// - a photo strip on each pet card
//   (PHOTOS · 34   |   View all ›)
//
// - a full gallery, grouped by visit date,
//   12 photos per page
//
// No new database queries. The photo rows are
// already loaded by loadPetStats(); this block
// only creates signed URLs for what is on
// screen.
// ========================================


// ========================================
// SETTINGS
// ========================================

const PET_GALLERY_PAGE_SIZE =
    12;


const PET_CARD_PREVIEW_COUNT =
    4;


// ========================================
// GALLERY STATE
// ========================================

let currentPetPhotos =
    new Map();


let petGalleryPetId =
    null;


let petGalleryPage =
    0;


// ========================================
// LOAD PHOTOS PER PET
// ========================================
//
// Runs automatically after loadPetStats().
// See the wrapper at the bottom of this block.
// ========================================

async function loadPetPhotoPreviews() {

    currentPetPhotos =
        new Map();


    if (
        !currentUser?.id ||
        currentPets.length === 0
    ) {

        return;

    }


    // ========================================
    // COMPLETED VISITS
    // ========================================

    const completedVisits =
        currentVisits.filter(
            isCompletedVisit
        );


    if (
        completedVisits.length === 0
    ) {

        return;

    }


    const visitsById =
        new Map(
            completedVisits.map(
                visit => [
                    Number(
                        visit.id
                    ),
                    visit
                ]
            )
        );


    // ========================================
    // LOAD PHOTO ROWS
    // ========================================

    let photoRows =
        [];


    try {

        const {
            data,
            error
        } =
            await supabaseClient
                .from(
                    "visit_photos"
                )
                .select(
                    "id, visit_id, storage_path, photo_type, created_at, sort_order"
                )
                .in(
                    "visit_id",
                    Array.from(
                        visitsById.keys()
                    )
                )
                .eq(
                    "photo_type",
                    "visit"
                );


        if (
            error
        ) {

            throw error;

        }


        photoRows =
            data ||
            [];

    }
    catch (
        error
    ) {

        console.error(
            "Pet photo load error:",
            error
        );


        return;

    }


    // ========================================
    // GROUP PHOTOS BY PET
    // ========================================

    currentPets.forEach(
        pet => {

            const petId =
                Number(
                    pet.id
                );


            const petVisitIds =
                new Set(
                    currentVisitPets
                        .filter(
                            relation =>
                                Number(
                                    relation.pet_id
                                ) === petId
                        )
                        .map(
                            relation =>
                                Number(
                                    relation.visit_id
                                )
                        )
                );


            // ========================================
            // LEGACY SINGLE-PET VISITS
            // ========================================

            completedVisits.forEach(
                visit => {

                    if (
                        Number(
                            visit.pet_id
                        ) === petId
                    ) {

                        petVisitIds.add(
                            Number(
                                visit.id
                            )
                        );

                    }

                }
            );


            const petPhotos =
                photoRows
                    .filter(
                        photo =>
                            petVisitIds.has(
                                Number(
                                    photo.visit_id
                                )
                            )
                    )
                    .map(
                        photo => {

                            const visit =
                                visitsById.get(
                                    Number(
                                        photo.visit_id
                                    )
                                );


                            return {

                                id:
                                    photo.id,

                                storagePath:
                                    photo.storage_path,

                                visitId:
                                    Number(
                                        photo.visit_id
                                    ),

                                visitDate:
                                    visit?.visit_date ||
                                    "",

                                createdAt:
                                    photo.created_at,

                                sortOrder:
                                    Number(
                                        photo.sort_order ||
                                        0
                                    )

                            };

                        }
                    )
                    .sort(
                        (
                            first,
                            second
                        ) => {

                            // newest visit first

                            if (
                                first.visitDate !==
                                second.visitDate
                            ) {

                                return String(
                                    second.visitDate
                                ).localeCompare(
                                    String(
                                        first.visitDate
                                    )
                                );

                            }


                            return (
                                first.sortOrder -
                                second.sortOrder
                            );

                        }
                    );


            currentPetPhotos.set(
                petId,
                petPhotos
            );

        }
    );


    // ========================================
    // SIGN THE PET CARD PREVIEWS
    // ========================================

    await Promise.all(
        Array.from(
            currentPetPhotos.entries()
        ).map(
            async (
                [
                    petId,
                    photos
                ]
            ) => {

                const previews =
                    photos.slice(
                        0,
                        PET_CARD_PREVIEW_COUNT
                    );


                await Promise.all(
                    previews.map(
                        async photo => {

                            photo.thumbUrl =
                                await getVisitPhotoThumbUrl(
                                    photo.storagePath
                                ) ||
                                await getVisitPhotoFullUrl(
                                    photo.storagePath
                                );

                        }
                    )
                );

            }
        )
    );


    console.log(
        "Pet photos loaded:",
        currentPetPhotos.size
    );

}


// ========================================
// SIGNED FULL-SIZE URL
// ========================================

async function getVisitPhotoFullUrl(
    storagePath
) {

    if (
        !storagePath
    ) {

        return null;

    }


    try {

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
                    storagePath,
                    3600
                );


        if (
            error ||
            !data?.signedUrl
        ) {

            return null;

        }


        return data.signedUrl;

    }
    catch (
        error
    ) {

        console.warn(
            "Visit photo URL error:",
            error
        );


        return null;

    }

}


// ========================================
// GET PET PHOTOS
// ========================================

function getPetPhotos(
    petId
) {

    return (
        currentPetPhotos.get(
            Number(
                petId
            )
        ) ||
        []
    );

}


// ========================================
// PET CARD PHOTO STRIP
// ========================================
//
// Returns an empty string when the pet has no
// photos yet.
// ========================================

function buildPetPhotoStripHtml(
    pet
) {

    const photos =
        getPetPhotos(
            pet?.id
        );


    if (
        photos.length === 0
    ) {

        return "";

    }


    const previews =
        photos.slice(
            0,
            PET_CARD_PREVIEW_COUNT
        );


    const remaining =
        photos.length -
        previews.length;


    const tiles =
        previews
            .map(
                (
                    photo,
                    index
                ) => {

                    const isLastTile =
                        index ===
                        previews.length - 1;


                    // ========================================
                    // "+124" OVERLAY ON THE LAST TILE
                    // ========================================

                    if (
                        isLastTile &&
                        remaining > 0
                    ) {

                        return `
                            <button
                                type="button"
                                class="pet-photo-tile pet-photo-tile-more"
                                data-pet-gallery-open="${pet.id}"
                                aria-label="View all ${photos.length} photos"
                            >
                                +${remaining}
                            </button>
                        `;

                    }


                    return `
                        <button
                            type="button"
                            class="pet-photo-tile"
                            data-pet-gallery-open="${pet.id}"
                            aria-label="View all photos"
                        >
                            ${
                                photo.thumbUrl

                                    ? `
                                        <img
                                            src="${escapeHtml(
                                                photo.thumbUrl
                                            )}"
                                            alt="Visit photo"
                                            loading="lazy"
                                        >
                                    `

                                    : ""
                            }
                        </button>
                    `;

                }
            )
            .join("");


    return `

        <div class="pet-photo-strip">


            <div class="pet-photo-strip-heading">

                <span class="pet-photo-strip-label">
                    Photos &nbsp;·&nbsp; ${photos.length}
                </span>

                <button
                    type="button"
                    class="pet-photo-strip-link"
                    data-pet-gallery-open="${pet.id}"
                >
                    View all &rsaquo;
                </button>

            </div>


            <div class="pet-photo-tiles">
                ${tiles}
            </div>


        </div>

    `;

}


// ========================================
// OPEN GALLERY
// ========================================

async function openPetGallery(
    petId
) {

    const pet =
        currentPets.find(
            item =>
                Number(
                    item.id
                ) ===
                Number(
                    petId
                )
        );


    if (
        !pet
    ) {

        return;

    }


    closePetGallery();


    petGalleryPetId =
        Number(
            petId
        );


    petGalleryPage =
        0;


    const photos =
        getPetPhotos(
            petId
        );


    const totalPages =
        Math.max(
            1,
            Math.ceil(
                photos.length /
                PET_GALLERY_PAGE_SIZE
            )
        );


    const overlay =
        document.createElement(
            "div"
        );


    overlay.id =
        "pet-gallery";


    overlay.className =
        "pet-gallery";


    overlay.innerHTML =
        `

            <div
                class="pet-gallery-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="${escapeHtml(
                    `${pet.name || "Pet"} photos`
                )}"
            >


                <div class="pet-gallery-header">

                    <div>

                        <span class="pet-gallery-eyebrow">
                            Photos
                        </span>

                        <h3>
                            ${escapeHtml(
                                pet.name ||
                                "Pet"
                            )}
                        </h3>

                        <p>
                            ${photos.length} ${
                                photos.length === 1
                                    ? "photo"
                                    : "photos"
                            }
                        </p>

                    </div>


                    <button
                        type="button"
                        class="pet-gallery-close"
                        data-pet-gallery-close
                        aria-label="Close photos"
                    >
                        ×
                    </button>

                </div>


                <div
                    class="pet-gallery-body"
                    id="pet-gallery-body"
                >

                    <div class="pet-gallery-loading">
                        Loading photos...
                    </div>

                </div>


                ${
                    totalPages > 1

                        ? `

                            <div class="pet-gallery-footer">

                                <button
                                    type="button"
                                    class="pet-gallery-page-button"
                                    data-pet-gallery-previous
                                    aria-label="Previous page"
                                >
                                    &lsaquo;
                                </button>

                                <span
                                    class="pet-gallery-page-status"
                                    id="pet-gallery-page-status"
                                >
                                    Page 1 of ${totalPages}
                                </span>

                                <button
                                    type="button"
                                    class="pet-gallery-page-button"
                                    data-pet-gallery-next
                                    aria-label="Next page"
                                >
                                    &rsaquo;
                                </button>

                            </div>

                        `

                        : ""
                }


            </div>

        `;


    document.body.appendChild(
        overlay
    );


    document.body.classList.add(
        "pet-gallery-open"
    );


    // ========================================
    // GALLERY EVENTS
    // ========================================

    overlay.addEventListener(
        "click",
        async event => {


            if (
                event.target === overlay ||
                event.target.closest(
                    "[data-pet-gallery-close]"
                )
            ) {

                closePetGallery();


                return;

            }


            if (
                event.target.closest(
                    "[data-pet-gallery-previous]"
                )
            ) {

                await changePetGalleryPage(
                    -1
                );


                return;

            }


            if (
                event.target.closest(
                    "[data-pet-gallery-next]"
                )
            ) {

                await changePetGalleryPage(
                    1
                );


                return;

            }


            // ========================================
            // OPEN ONE PHOTO FULL SIZE
            // ========================================

            const photoButton =
                event.target.closest(
                    "[data-pet-gallery-photo]"
                );


            if (
                photoButton
            ) {

                const storagePath =
                    photoButton.dataset
                        .petGalleryPhoto;


                const fullUrl =
                    await getVisitPhotoFullUrl(
                        storagePath
                    );


                if (
                    fullUrl
                ) {

                    openClientReportLightbox(
                        fullUrl
                    );

                }

            }

        }
    );


    await renderPetGalleryPage();


    overlay
        .querySelector(
            "[data-pet-gallery-close]"
        )
        ?.focus();

}


// ========================================
// CLOSE GALLERY
// ========================================

function closePetGallery() {

    document
        .getElementById(
            "pet-gallery"
        )
        ?.remove();


    document.body.classList.remove(
        "pet-gallery-open"
    );


    petGalleryPetId =
        null;


    petGalleryPage =
        0;

}


// ========================================
// CHANGE PAGE
// ========================================

async function changePetGalleryPage(
    direction
) {

    const photos =
        getPetPhotos(
            petGalleryPetId
        );


    const totalPages =
        Math.max(
            1,
            Math.ceil(
                photos.length /
                PET_GALLERY_PAGE_SIZE
            )
        );


    const nextPage =
        petGalleryPage +
        direction;


    if (
        nextPage < 0 ||
        nextPage > totalPages - 1
    ) {

        return;

    }


    petGalleryPage =
        nextPage;


    await renderPetGalleryPage();


    document
        .getElementById(
            "pet-gallery-body"
        )
        ?.scrollTo({
            top: 0,
            behavior: "smooth"
        });

}


// ========================================
// RENDER ONE PAGE
// ========================================

async function renderPetGalleryPage() {

    const body =
        document.getElementById(
            "pet-gallery-body"
        );


    if (
        !body
    ) {

        return;

    }


    const photos =
        getPetPhotos(
            petGalleryPetId
        );


    const totalPages =
        Math.max(
            1,
            Math.ceil(
                photos.length /
                PET_GALLERY_PAGE_SIZE
            )
        );


    const pagePhotos =
        photos.slice(
            petGalleryPage *
            PET_GALLERY_PAGE_SIZE,

            (
                petGalleryPage + 1
            ) *
            PET_GALLERY_PAGE_SIZE
        );


    // ========================================
    // SIGN THIS PAGE ONLY
    // ========================================

    await Promise.all(
        pagePhotos.map(
            async photo => {

                if (
                    photo.thumbUrl
                ) {

                    return;

                }


                photo.thumbUrl =
                    await getVisitPhotoThumbUrl(
                        photo.storagePath
                    ) ||
                    await getVisitPhotoFullUrl(
                        photo.storagePath
                    );

            }
        )
    );


    // ========================================
    // GROUP BY VISIT DATE
    // ========================================

    const photosByDate =
        new Map();


    pagePhotos.forEach(
        photo => {

            const date =
                photo.visitDate ||
                "";


            if (
                !photosByDate.has(
                    date
                )
            ) {

                photosByDate.set(
                    date,
                    []
                );

            }


            photosByDate
                .get(
                    date
                )
                .push(
                    photo
                );

        }
    );


    // ========================================
    // BUILD PAGE
    // ========================================

    body.innerHTML =
        Array.from(
            photosByDate.entries()
        )
            .map(
                (
                    [
                        date,
                        datePhotos
                    ]
                ) => `

                    <section class="pet-gallery-group">


                        <h4 class="pet-gallery-group-date">
                            ${escapeHtml(
                                date
                                    ? formatLongDate(
                                        date
                                    )
                                    : "Visit"
                            )}
                        </h4>


                        <div class="pet-gallery-grid">

                            ${datePhotos
                                .map(
                                    photo => `

                                        <button
                                            type="button"
                                            class="pet-gallery-photo"
                                            data-pet-gallery-photo="${escapeHtml(
                                                photo.storagePath
                                            )}"
                                            aria-label="Open photo full size"
                                        >

                                            ${
                                                photo.thumbUrl

                                                    ? `
                                                        <img
                                                            src="${escapeHtml(
                                                                photo.thumbUrl
                                                            )}"
                                                            alt="Visit photo"
                                                            loading="lazy"
                                                        >
                                                    `

                                                    : `
                                                        <span class="pet-gallery-photo-missing">
                                                            Photo
                                                        </span>
                                                    `
                                            }

                                        </button>

                                    `
                                )
                                .join("")}

                        </div>


                    </section>

                `
            )
            .join("");


    // ========================================
    // UPDATE PAGER
    // ========================================

    const status =
        document.getElementById(
            "pet-gallery-page-status"
        );


    if (
        status
    ) {

        status.textContent =
            `Page ${petGalleryPage + 1} of ${totalPages}`;

    }


    document
        .querySelector(
            "[data-pet-gallery-previous]"
        )
        ?.toggleAttribute(
            "disabled",
            petGalleryPage === 0
        );


    document
        .querySelector(
            "[data-pet-gallery-next]"
        )
        ?.toggleAttribute(
            "disabled",
            petGalleryPage >=
            totalPages - 1
        );

}


// ========================================
// OPEN GALLERY FROM THE PET CARD
// ========================================

document.addEventListener(
    "click",
    event => {

        const openButton =
            event.target.closest(
                "[data-pet-gallery-open]"
            );


        if (
            !openButton
        ) {

            return;

        }


        openPetGallery(
            openButton.dataset
                .petGalleryOpen
        );

    }
);


// ========================================
// CLOSE GALLERY WITH ESCAPE
// ========================================

document.addEventListener(
    "keydown",
    event => {

        if (
            event.key !== "Escape"
        ) {

            return;

        }


        // ========================================
        // THE LIGHTBOX CLOSES FIRST
        // ========================================

        if (
            document.querySelector(
                ".client-report-lightbox"
            )
        ) {

            return;

        }


        if (
            document.getElementById(
                "pet-gallery"
            )
        ) {

            closePetGallery();

        }

    }
);


// ========================================
// LOAD PHOTOS WITH THE PET STATS
// ========================================
//
// loadPetStats() is already called from
// loadDashboard() and refreshPets(), so
// wrapping it means no extra edits.
// ========================================

const originalLoadPetStats =
    loadPetStats;


loadPetStats =
    async function () {

        await originalLoadPetStats();


        await loadPetPhotoPreviews();

    };


// ========================================
// DROP-IN VISIT STATS
// ========================================
//
// Paste this entire block at the BOTTOM of
// portal.js, below the gallery block.
//
// Adds care-visit stats for pets that don't
// get walks:
//
//   VISITS  |  TOGETHER  |  PHOTOS
//
// and, for pets that get BOTH, adds a
// "Drop-in visits" line to the walk records
// so the other visits are still credited.
//
// It replaces buildPetStatsHtml(). The old
// version stays where it is -- the last
// function declaration wins.
// ========================================


// ========================================
// NON-WALK VISIT CHECK
// ========================================
//
// Anything completed that is NOT a recorded
// walk: drop-ins, pet sitting, boarding.
//
// Meet & greets are left out, since those
// aren't really care visits.
// ========================================

function isCareVisit(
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


    return !(
        serviceName.includes(
            "meet & greet"
        ) ||
        serviceName.includes(
            "meet and greet"
        )
    );

}


// ========================================
// LOAD CARE VISIT STATS
// ========================================
//
// Runs after loadPetStats() and adds the
// care-visit numbers onto the same entry.
// ========================================

function loadPetCareStats() {

    if (
        currentPets.length === 0
    ) {

        return;

    }


    const completedVisits =
        currentVisits.filter(
            isCompletedVisit
        );


    const visitsById =
        new Map(
            completedVisits.map(
                visit => [
                    Number(
                        visit.id
                    ),
                    visit
                ]
            )
        );


    // ========================================
    // CURRENT MONTH
    // ========================================

    const now =
        new Date();


    const monthPrefix =
        `${now.getFullYear()}-${String(
            now.getMonth() + 1
        ).padStart(2, "0")}`;


    currentPets.forEach(
        pet => {

            const petId =
                Number(
                    pet.id
                );


            // ========================================
            // VISIT IDS FOR THIS PET
            // ========================================

            const petVisitIds =
                new Set(
                    currentVisitPets
                        .filter(
                            relation =>
                                Number(
                                    relation.pet_id
                                ) === petId
                        )
                        .map(
                            relation =>
                                Number(
                                    relation.visit_id
                                )
                        )
                );


            completedVisits.forEach(
                visit => {

                    if (
                        Number(
                            visit.pet_id
                        ) === petId
                    ) {

                        petVisitIds.add(
                            Number(
                                visit.id
                            )
                        );

                    }

                }
            );


            let careVisitCount =
                0;

            let careVisitsThisMonth =
                0;

            let careSeconds =
                0;

            let lastCareVisitDate =
                null;

            let longestCareMinutes =
                0;


            petVisitIds.forEach(
                visitId => {

                    const visit =
                        visitsById.get(
                            visitId
                        );


                    if (
                        !visit ||
                        !isCareVisit(
                            visit
                        )
                    ) {

                        return;

                    }


                    // ========================================
                    // SKIP RECORDED WALKS
                    // ========================================
                    //
                    // Those are already counted in the
                    // walk stats block.
                    // ========================================

                    if (
                        isWalkingServiceVisit(
                            visit
                        )
                    ) {

                        return;

                    }


                    careVisitCount += 1;


                    if (
                        String(
                            visit.visit_date ||
                            ""
                        ).startsWith(
                            monthPrefix
                        )
                    ) {

                        careVisitsThisMonth += 1;

                    }


                    // ========================================
                    // TIME TOGETHER
                    // ========================================

                    const checkedInAt =
                        visit.checked_in_at
                            ? new Date(
                                visit.checked_in_at
                            ).getTime()
                            : null;


                    const completedAt =
                        visit.completed_at
                            ? new Date(
                                visit.completed_at
                            ).getTime()
                            : null;


                    if (
                        Number.isFinite(
                            checkedInAt
                        ) &&
                        Number.isFinite(
                            completedAt
                        ) &&
                        completedAt > checkedInAt
                    ) {

                        const visitSeconds =
                            Math.floor(
                                (
                                    completedAt -
                                    checkedInAt
                                ) /
                                1000
                            );


                        careSeconds +=
                            visitSeconds;


                        longestCareMinutes =
                            Math.max(
                                longestCareMinutes,
                                Math.round(
                                    visitSeconds /
                                    60
                                )
                            );

                    }


                    // ========================================
                    // MOST RECENT VISIT
                    // ========================================

                    if (
                        !lastCareVisitDate ||
                        String(
                            visit.visit_date ||
                            ""
                        ) > lastCareVisitDate
                    ) {

                        lastCareVisitDate =
                            visit.visit_date;

                    }

                }
            );


            // ========================================
            // SAVE ONTO THE PET'S STATS
            // ========================================

            const existingStats =
                currentPetStats.get(
                    petId
                ) ||
                {

                    walkCount: 0,

                    walksThisMonth: 0,

                    miles: 0,

                    hours: 0,

                    photoCount:
                        getPetPhotos(
                            petId
                        ).length,

                    longestWalk: null

                };


            currentPetStats.set(
                petId,
                {

                    ...existingStats,

                    careVisitCount,

                    careVisitsThisMonth,

                    careHours:
                        careSeconds /
                        3600,

                    lastCareVisitDate,

                    longestCareMinutes

                }
            );

        }
    );

}


// ========================================
// CARE VISIT LABEL
// ========================================

function formatCareVisitCount(
    count
) {

    return `${count} ${
        count === 1
            ? "visit"
            : "visits"
    }`;

}


// ========================================
// BUILD PET STATS HTML
// ========================================
//
// Replaces the original. Three cases:
//
// 1. walks recorded      -> walk stats
//                           (+ drop-in line)
//
// 2. care visits only    -> care stats
//
// 3. neither             -> nothing
// ========================================

function buildPetStatsHtml(
    pet
) {

    const stats =
        getPetStats(
            pet?.id
        );


    if (
        !stats
    ) {

        return "";

    }


    // ========================================
    // WALK STATS
    // ========================================

    if (
        stats.walkCount > 0
    ) {

        return buildPetWalkStatsHtml(
            stats
        );

    }


    // ========================================
    // CARE VISIT STATS
    // ========================================

    if (
        Number(
            stats.careVisitCount ||
            0
        ) > 0
    ) {

        return buildPetCareStatsHtml(
            stats
        );

    }


    return "";

}


// ========================================
// WALK STATS BLOCK
// ========================================

function buildPetWalkStatsHtml(
    stats
) {

    const milestoneText =
        getPetMilestoneText(
            stats.miles
        );


    const longestWalkText =
        stats.longestWalk

            ? `${formatPetStatMiles(
                stats.longestWalk.meters /
                METERS_PER_MILE
            )} mi &nbsp;·&nbsp; ${escapeHtml(
                formatPetStatDate(
                    stats.longestWalk.visitDate
                )
            )}`

            : "—";


    const careVisitCount =
        Number(
            stats.careVisitCount ||
            0
        );


    return `

        <div class="pet-stats-block">


            <div class="pet-stats-heading">

                <span class="pet-stats-label">
                    Walk Stats
                </span>

                <span class="pet-stats-scope">
                    All time
                </span>

            </div>


            <div class="pet-stats-tiles">

                <div class="pet-stats-tile">

                    <strong>
                        ${stats.walkCount}
                    </strong>

                    <span>
                        Walks
                    </span>

                </div>


                <div class="pet-stats-tile">

                    <strong>
                        ${formatPetStatMiles(
                            stats.miles
                        )}
                    </strong>

                    <span>
                        Miles
                    </span>

                </div>


                <div class="pet-stats-tile">

                    <strong>
                        ${formatPetStatHours(
                            stats.hours
                        )}
                    </strong>

                    <span>
                        Together
                    </span>

                </div>

            </div>


            ${
                milestoneText

                    ? `
                        <div class="pet-stats-milestone">

                            <span
                                class="pet-stats-milestone-icon"
                                aria-hidden="true"
                            >
                                🐾
                            </span>

                            <span>
                                ${escapeHtml(
                                    milestoneText
                                )}
                            </span>

                        </div>
                    `

                    : ""
            }


            <div class="pet-stats-records">

                <div class="pet-stats-record">

                    <span>
                        Walks this month
                    </span>

                    <strong>
                        ${stats.walksThisMonth}
                    </strong>

                </div>


                <div class="pet-stats-record">

                    <span>
                        Longest walk
                    </span>

                    <strong>
                        ${longestWalkText}
                    </strong>

                </div>


                ${
                    careVisitCount > 0

                        ? `
                            <div class="pet-stats-record">

                                <span>
                                    Other visits
                                </span>

                                <strong>
                                    ${formatCareVisitCount(
                                        careVisitCount
                                    )}
                                </strong>

                            </div>
                        `

                        : ""
                }


                <div class="pet-stats-record">

                    <span>
                        Photos received
                    </span>

                    <strong>
                        ${stats.photoCount}
                    </strong>

                </div>

            </div>


        </div>

    `;

}


// ========================================
// CARE VISIT STATS BLOCK
// ========================================

function buildPetCareStatsHtml(
    stats
) {

    const lastVisitText =
        stats.lastCareVisitDate

            ? escapeHtml(
                formatPetStatDate(
                    stats.lastCareVisitDate
                )
            )

            : "—";


    const longestVisitText =
        Number(
            stats.longestCareMinutes ||
            0
        ) > 0

            ? `${stats.longestCareMinutes} min`

            : "—";


    return `

        <div class="pet-stats-block">


            <div class="pet-stats-heading">

                <span class="pet-stats-label">
                    Visit Stats
                </span>

                <span class="pet-stats-scope">
                    All time
                </span>

            </div>


            <div class="pet-stats-tiles">

                <div class="pet-stats-tile">

                    <strong>
                        ${stats.careVisitCount}
                    </strong>

                    <span>
                        Visits
                    </span>

                </div>


                <div class="pet-stats-tile">

                    <strong>
                        ${formatPetStatHours(
                            stats.careHours
                        )}
                    </strong>

                    <span>
                        Together
                    </span>

                </div>


                <div class="pet-stats-tile">

                    <strong>
                        ${stats.photoCount}
                    </strong>

                    <span>
                        Photos
                    </span>

                </div>

            </div>


            <div class="pet-stats-records">

                <div class="pet-stats-record">

                    <span>
                        Visits this month
                    </span>

                    <strong>
                        ${stats.careVisitsThisMonth}
                    </strong>

                </div>


                <div class="pet-stats-record">

                    <span>
                        Longest visit
                    </span>

                    <strong>
                        ${longestVisitText}
                    </strong>

                </div>


                <div class="pet-stats-record">

                    <span>
                        Last visit
                    </span>

                    <strong>
                        ${lastVisitText}
                    </strong>

                </div>

            </div>


        </div>

    `;

}


// ========================================
// LOAD CARE STATS WITH THE PET STATS
// ========================================

const originalLoadPetStatsForCare =
    loadPetStats;


loadPetStats =
    async function () {

        await originalLoadPetStatsForCare();


        loadPetCareStats();

    };

// ========================================
// DESKTOP HOME BANNER
// ========================================
//
// On desktop, moves the Book Service and
// Message Us buttons up into the greeting
// banner. Below 1024px they go back where
// they were, so mobile is unchanged.
// ========================================


let quickActionsHomeParent =
    null;


let quickActionsHomeNextSibling =
    null;


// ========================================
// WRAP THE GREETING TEXT
// ========================================

function wrapDesktopGreetingCopy(
    greeting
) {

    if (
        greeting.querySelector(
            ".mobile-home-greeting-copy"
        )
    ) {

        return;

    }


    const copy =
        document.createElement(
            "div"
        );


    copy.className =
        "mobile-home-greeting-copy";


    Array.from(
        greeting.children
    )
        .filter(
            child =>
                child.tagName === "H2" ||
                child.tagName === "P"
        )
        .forEach(
            child => {

                copy.appendChild(
                    child
                );

            }
        );


    greeting.prepend(
        copy
    );

}


// ========================================
// SYNC THE BANNER LAYOUT
// ========================================

function syncDesktopHomeBanner() {

    const greeting =
        document.querySelector(
            ".mobile-home-greeting"
        );


    const quickActions =
        document.querySelector(
            ".mobile-home-section:has(.mobile-home-quick-actions)"
        );


    if (
        !greeting ||
        !quickActions
    ) {

        return;

    }


    if (
        !quickActionsHomeParent
    ) {

        quickActionsHomeParent =
            quickActions.parentElement;


        quickActionsHomeNextSibling =
            quickActions.nextElementSibling;

    }


    // ========================================
    // DESKTOP — MOVE INTO THE BANNER
    // ========================================

    if (
        desktopLayoutQuery.matches
    ) {

        wrapDesktopGreetingCopy(
            greeting
        );


        if (
            quickActions.parentElement !==
            greeting
        ) {

            greeting.appendChild(
                quickActions
            );

        }


        return;

    }


    // ========================================
    // MOBILE — PUT IT BACK
    // ========================================

    if (
        quickActions.parentElement ===
            greeting &&
        quickActionsHomeParent
    ) {

        quickActionsHomeParent.insertBefore(
            quickActions,
            quickActionsHomeNextSibling
        );

    }

}


// ========================================
// RUN WITH THE HOME SCREEN
// ========================================

const originalRenderMobileHomeDashboardForBanner =
    renderMobileHomeDashboard;


renderMobileHomeDashboard =
    async function () {

        await originalRenderMobileHomeDashboardForBanner();


        syncDesktopHomeBanner();

    };


// ========================================
// RUN WHEN THE BREAKPOINT CHANGES
// ========================================

desktopLayoutQuery.addEventListener(
    "change",
    syncDesktopHomeBanner
);


window.setTimeout(
    syncDesktopHomeBanner,
    0
);

// GOOGLE REVIEW CREDIT
// ========================================
//
// Paste this entire block at the BOTTOM of
// portal.js.
//
// Where the card appears:
//
//   not claimed + 2 or more visits
//       -> thin strip on Home,
//          under the greeting
//
//   claimed, waiting, or paid
//       -> full card on Profile,
//          under Notifications
//
//   excluded
//       -> nowhere
// ========================================
 
 
// ========================================
// SETTINGS
// ========================================
//
// GOOGLE_REVIEW_URL
//
//   Your "write a review" link. Google
//   Business Profile -> Ask for reviews.
//
// REVIEW_MIN_VISITS
//
//   Completed visits before a client is asked,
//   so brand-new clients aren't asked to
//   review a service they haven't had yet.
// ========================================
 
const GOOGLE_REVIEW_URL =
    "https://g.page/r/CUIId14weH0HEAE/review";
 
 
const REVIEW_CREDIT_AMOUNT =
    10;
 
 
const REVIEW_MIN_VISITS =
    2;
 
 
// ========================================
// STATE
// ========================================
 
let currentReviewClaim =
    null;

// Known once the server answers (or this phone remembers the last answer),
// so Home doesn't flash "Leave a review" at someone who already reviewed.
let reviewClaimKnown =
    false;

const REVIEW_CLAIM_SAVED_KEY =
    "pis-review-claim";

function readSavedReviewClaim() {
    try {
        const saved = JSON.parse(localStorage.getItem(REVIEW_CLAIM_SAVED_KEY) || "null");
        return saved && saved.uid === currentUser?.id ? saved : null;
    } catch (error) {
        return null;
    }
}
 
 
// ========================================
// LOAD MY CLAIM
// ========================================
 
async function loadMyReviewClaim() {
 
    if (
        !currentUser?.id
    ) {
 
        return;
 
    }
 
 
    try {
 
        const {
            data,
            error
        } =
            await supabaseClient
                .rpc(
                    "get_my_review_claim"
                );
 
 
        if (
            error
        ) {
 
            throw error;
 
        }
 
 
                currentReviewClaim =
            Array.isArray(
                data
            )
                ? data[0] || null
                : data || null;

        try {
            localStorage.setItem(REVIEW_CLAIM_SAVED_KEY, JSON.stringify({ uid: currentUser.id, claim: currentReviewClaim }));
        } catch (saveError) { /* ignore */ }
 
    }
    catch (
        error
    ) {
 
        console.error(
            "Review claim load error:",
            error
        );
 
 
        currentReviewClaim =
            null;
 
    }
 
 
    reviewClaimKnown = true;

    renderReviewCreditCard();
 
}
 
 
// ========================================
// IS THIS CLIENT ELIGIBLE?
// ========================================
 
function isEligibleForReviewCredit() {
 
    const completedCount =
        currentVisits.filter(
            isCompletedVisit
        ).length;
 
 
    return (
        completedCount >=
        REVIEW_MIN_VISITS
    );
 
}
 
 
// ========================================
// GET THE CARD ELEMENT
// ========================================
 
function getReviewCreditCard() {
 
    let card =
        document.getElementById(
            "client-review-credit-card"
        );
 
 
    if (
        !card
    ) {
 
        card =
            document.createElement(
                "section"
            );
 
 
        card.id =
            "client-review-credit-card";
 
    }
 
 
    return card;
 
}
 
 
// ========================================
// PUT THE CARD WHERE IT BELONGS
// ========================================
 
function mountReviewCreditCard(
    card,
    onHome
) {
 
    document.body.classList.toggle(
        "home-review-prompt",
        onHome
    );
 
 
    // ========================================
    // HOME — UNDER THE GREETING
    // ========================================
 
    if (
        onHome
    ) {
 
        const greeting =
            document.querySelector(
                ".mobile-home-greeting"
            );
 
 
        if (
            !greeting
        ) {
 
            return false;
 
        }
 
 
        card.className =
            "client-review-credit-card client-review-credit-strip";
 
 
        if (
            card.previousElementSibling !==
            greeting
        ) {
 
            greeting.insertAdjacentElement(
                "afterend",
                card
            );
 
        }
 
 
        return true;
 
    }
 
 
    // ========================================
    // PROFILE — UNDER NOTIFICATIONS
    // ========================================
 
    const anchor =
        document.getElementById(
            "client-push-settings-card"
        ) ||
        document.getElementById(
            "household-section"
        );
 
 
    if (
        !anchor
    ) {
 
        return false;
 
    }
 
 
    card.className =
        "client-review-credit-card";
 
 
    if (
        card.previousElementSibling !==
        anchor
    ) {
 
        anchor.insertAdjacentElement(
            "afterend",
            card
        );
 
    }
 
 
    return true;
 
}
 
 
// ========================================
// RENDER THE CARD
// ========================================
//
// Everything except the final thank-you stays
// on Home, so the card never vanishes out from
// under someone mid-flow.
// ========================================
 
function renderReviewCreditCard() {

    // Not heard from the server yet: use what this phone last knew, or wait.
    if (!reviewClaimKnown) {
        const saved = readSavedReviewClaim();
        if (saved) {
            currentReviewClaim = saved.claim || null;
        } else {
            document.getElementById("client-review-credit-card")?.remove();
            document.body.classList.remove("home-review-prompt");
            return;
        }
    }

 
    const card =
        getReviewCreditCard();
 
 
    const status =
        String(
            currentReviewClaim?.status ||
            ""
        )
            .trim()
            .toLowerCase();
 
 
    // ========================================
    // EXCLUDED — NEVER SHOW ANYTHING
    // ========================================
 
    if (
        status === "excluded"
    ) {
 
        card.remove();
 
 
        document.body.classList.remove(
            "home-review-prompt"
        );
 
 
        return;
 
    }
 
 
    // ========================================
    // PAID — QUIET CARD ON PROFILE
    // ========================================
 
    if (
        status === "approved"
    ) {

        // ========================================
        // HIDE THE THANK-YOU AFTER 30 DAYS
        // ========================================
        //
        // The claim stays in the database, so the
        // credit still can't be claimed twice.
        // Only the card goes away.
        // ========================================

        const reviewedAt =
            currentReviewClaim?.reviewed_at
                ? new Date(
                    currentReviewClaim.reviewed_at
                ).getTime()
                : null;


        const thirtyDays =
            30 * 24 * 60 * 60 * 1000;


        if (
            Number.isFinite(
                reviewedAt
            ) &&
            Date.now() - reviewedAt > thirtyDays
        ) {

            card.remove();


            document.body.classList.remove(
                "home-review-prompt"
            );


            return;

        }


        if (
            !mountReviewCreditCard(
                card,
                true
            )
        ) {

            return;

        }
 
 
        const amount =
            Number(
                currentReviewClaim
                    ?.credit_amount ||
                0
            );
 
        card.innerHTML =
            `

                <div class="review-strip-row">

                    <span
                        class="review-strip-icon review-strip-icon-done"
                        aria-hidden="true"
                    >
                        ✓
                    </span>


                    <div class="review-strip-copy">

                        <strong>
                            Thanks for Your Review!
                        </strong>

                        <span>
                            ${
                                amount > 0

                                    ? `${amount.toLocaleString(
                                        "en-US",
                                        {
                                            style: "currency",
                                            currency: "USD"
                                        }
                                    )} added to your account credit.`

                                    : "Credit added to your account."
                            }
                        </span>

                    </div>

                </div>

            `;
 
 
        return;
 
    }
 
 
    // ========================================
    // NOTHING YET — CHECK ELIGIBILITY
    // ========================================
 
    if (
        !status &&
        !isEligibleForReviewCredit()
    ) {
 
        card.remove();
 
 
        document.body.classList.remove(
            "home-review-prompt"
        );
 
 
        return;
 
    }
 
 
    // ========================================
    // EVERY OTHER STATE LIVES ON HOME
    // ========================================
 
    if (
        !mountReviewCreditCard(
            card,
            true
        )
    ) {
 
        return;
 
    }
 
 
    card.classList.remove(
        "is-approved"
    );
 
 
    // ========================================
    // WAITING ON VERIFICATION
    // ========================================
 
    if (
        status === "confirmed"
    ) {
 
        card.innerHTML =
            `
 
                <div class="review-strip-row">
 
                    <span
                        class="review-strip-icon review-strip-icon-done"
                        aria-hidden="true"
                    >
                        ✓
                    </span>
 
 
                    <div class="review-strip-copy">
 
                        <strong>
                            Thanks! We're checking for your review
                        </strong>
 
                        <span>
                            Your credit will be added once we find it.
                        </span>
 
                    </div>
 
                </div>
 
            `;
 
 
        return;
 
    }
 
 
    // ========================================
    // DENIED
    // ========================================
 
    if (
        status === "denied"
    ) {
 
        card.innerHTML =
            `
 
                <div class="review-strip-row">
 
                    <span
                        class="review-strip-icon"
                        aria-hidden="true"
                    >
                        ⭐
                    </span>
 
 
                    <div class="review-strip-copy">
 
                        <strong>
                            We couldn't find your review yet
                        </strong>
 
                        <span>
                            Send us a message and we'll sort it out.
                        </span>
 
                    </div>
 
                </div>
 
            `;
 
 
        return;
 
    }
 
 
    // ========================================
    // CLICKED, NOT YET CONFIRMED
    // ========================================
 
    if (
        status === "pending"
    ) {
 
        card.innerHTML =
            `
 
                <div class="review-strip-row">
 
                    <span
                        class="review-strip-icon"
                        aria-hidden="true"
                    >
                        ⭐
                    </span>
 
 
                    <div class="review-strip-copy">
 
                        <strong>
                            Did you leave your review?
                        </strong>
 
                        <span>
                            Let us know and we'll add your credit.
                        </span>
 
                    </div>
 
 
                    <button
                        type="button"
                        class="review-strip-button"
                        data-review-confirm="${currentReviewClaim.id}"
                    >
                        Yes
                    </button>
 
                </div>
 
 
                <div class="review-strip-footer">
 
                    <button
                        type="button"
                        class="review-strip-link"
                        data-review-open
                    >
                        Open Google Again
                    </button>
 
                </div>
 
 
                <p
                    class="review-credit-message"
                    id="review-credit-message"
                ></p>
 
            `;
 
 
        return;
 
    }
 
 
    // ========================================
    // THE OFFER
    // ========================================
 
    card.innerHTML =
        `
 
            <div class="review-strip-row">
 
                <span
                    class="review-strip-icon"
                    aria-hidden="true"
                >
                    ⭐
                </span>
 
 
                <div class="review-strip-copy">
 
                    <strong>
                        Leave a Review, Get $${REVIEW_CREDIT_AMOUNT}
                    </strong>
 
                    <span>
                        Added to Your Account Credit
                    </span>
 
                </div>
 
 
                <button
                    type="button"
                    class="review-strip-button"
                    data-review-open
                >
                    Review
                </button>
 
            </div>
 
 
            <p
                class="review-credit-message"
                id="review-credit-message"
            ></p>
 
        `;
 
}
 
 
// ========================================
// OPEN GOOGLE + LOG THE CLICK
// ========================================
 
async function startReviewClaim() {
 
    const message =
        document.getElementById(
            "review-credit-message"
        );
 
 
    // ========================================
    // OPEN THE TAB FIRST
    // ========================================
    //
    // Opening it after the await would be
    // treated as a popup and blocked on iOS.
    // ========================================
 
    const reviewWindow =
        window.open(
            GOOGLE_REVIEW_URL,
            "_blank",
            "noopener,noreferrer"
        );
 
 
    try {
 
        const {
            data,
            error
        } =
            await supabaseClient
                .rpc(
                    "start_my_review_claim"
                );
 
 
        if (
            error
        ) {
 
            throw error;
 
        }
 
 
        console.log(
            "Review claim started:",
            data
        );
 
 
        await loadMyReviewClaim();
 
    }
    catch (
        error
    ) {
 
        console.error(
            "Review claim start error:",
            error
        );
 
 
        if (
            message
        ) {
 
            message.textContent = window.PisFormErrors ? PisFormErrors.serverText(error, "We couldn't start your review credit. Please try again.") : "We couldn't start your review credit. Please try again.";
 
        }
 
    }
 
 
    if (
        !reviewWindow
    ) {
 
        window.location.href =
            GOOGLE_REVIEW_URL;
 
    }
 
}
 
 
// ========================================
// CONFIRM THE REVIEW
// ========================================
 
async function confirmReviewClaim(
    claimId,
    button
) {
 
    const message =
        document.getElementById(
            "review-credit-message"
        );
 
 
    if (
        button
    ) {
 
        button.disabled =
            true;
 
 
        button.textContent =
            "Saving...";
 
    }
 
 
    try {
 
        const {
            error
        } =
            await supabaseClient
                .rpc(
                    "confirm_my_review_claim",
                    {
                        p_claim_id:
                            Number(
                                claimId
                            )
                    }
                );
 
 
        if (
            error
        ) {
 
            throw error;
 
        }
 
 
        await loadMyReviewClaim();
 
    }
    catch (
        error
    ) {
 
        console.error(
            "Review claim confirm error:",
            error
        );
 
 
        if (
            message
        ) {
 
            message.textContent =
                "We couldn't save that. Please try again.";
 
        }
 
 
        if (
            button
        ) {
 
            button.disabled =
                false;
 
 
            button.textContent =
                "Yes, I left a review";
 
        }
 
    }
 
}
 
 
// ========================================
// CARD EVENTS
// ========================================
 
document.addEventListener(
    "click",
    async event => {
 
 
        if (
            event.target.closest(
                "[data-review-open]"
            )
        ) {
 
            await startReviewClaim();
 
 
            return;
 
        }
 
 
        const confirmButton =
            event.target.closest(
                "[data-review-confirm]"
            );
 
 
        if (
            confirmButton
        ) {
 
            await confirmReviewClaim(
                confirmButton.dataset
                    .reviewConfirm,
                confirmButton
            );
 
        }
 
    }
);
 
 
// ========================================
// LOAD WITH THE HOUSEHOLD
// ========================================
 
const originalRenderHouseholdForReviews =
    renderHousehold;
 
 
renderHousehold =
    async function () {
 
        await originalRenderHouseholdForReviews();
 
 
        await loadMyReviewClaim();
 
    };
 
 
// ========================================
// RE-PLACE THE CARD WHEN HOME REDRAWS
// ========================================
 
const originalRenderMobileHomeForReviews =
    renderMobileHomeDashboard;
 
 
renderMobileHomeDashboard =
    async function () {
 
        await originalRenderMobileHomeForReviews();
 
 
        if (
            currentUser?.id
        ) {
 
            renderReviewCreditCard();
 
        }
 
    };

// ========================================
// CLIENT BOARDING PHOTO LIGHTBOX
// ========================================

function openClientBoardingPhotoLightbox(link) {
    const owner = link.closest('.client-boarding-dialog');
    if (!owner || document.querySelector('[data-boarding-photo-modal]')) return;

    const viewer = document.createElement('dialog');
    viewer.className = 'client-report-lightbox client-report-lightbox-visible';
    viewer.setAttribute('data-boarding-photo-modal', '');
    viewer.setAttribute('aria-label', 'Boarding photo');
    viewer.innerHTML = `
        <div class="client-report-lightbox-frame">
            <button type="button" class="client-report-lightbox-close"
                aria-label="Close photo" data-boarding-photo-close>×</button>
            <img class="client-report-lightbox-image" alt="Boarding photo">
        </div>`;

    const photo = viewer.querySelector('img');
    photo.src = link.href;
    photo.alt = link.querySelector('img')?.alt || 'Boarding photo';

    const close = () => viewer.close();
    viewer.querySelector('[data-boarding-photo-close]').addEventListener('click', close);
    viewer.addEventListener('click', event => {
        if (event.target === viewer) close();
    });
    viewer.addEventListener('cancel', event => {
        event.preventDefault();
        event.stopPropagation();
        close();
    });
    viewer.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
    });
    owner.addEventListener('close', close);
    viewer.addEventListener('close', () => {
        owner.removeEventListener('close', close);
        viewer.remove();
        if (owner.open && link.isConnected) link.focus({ preventScroll: true });
    }, { once: true });

    document.body.appendChild(viewer);
    viewer.showModal();
    viewer.querySelector('[data-boarding-photo-close]').focus({ preventScroll: true });
}

// Use the report lightbox appearance above the boarding dialog.
document.addEventListener('click', event => {
    const link = event.target.closest?.('.client-boarding-dialog .client-boarding-photo-grid a[href]');
    if (!link) return;
    if (window.PisPhotoGallery) return;   // the swipeable gallery (admin-photo-viewer.js) opens it
    event.preventDefault();
    event.stopPropagation();
    openClientBoardingPhotoLightbox(link);
}, true);

// ========================================
// END CLIENT BOARDING PHOTO LIGHTBOX
// ========================================


// ========================================
// PICK UP WHERE YOU LEFT OFF
// ========================================
//
// Phones often throw away a backgrounded page. This remembers the
// screen, scroll position, selected date and open messages, and
// puts the client back there after a reload (within 2 hours).
// ========================================

const CLIENT_VIEW_KEY =
    "pis-client-last-view";

const CLIENT_VIEW_RESTORE_MS =
    2 * 60 * 60 * 1000;

const CLIENT_VIEW_SCREENS =
    ["home", "services", "pets", "profile"];

let clientViewReady =
    false;

let clientViewRestoring =
    false;

function getCurrentClientScreen() {
    if (desktopLayoutQuery.matches) {
        return CLIENT_VIEW_SCREENS.includes(activeDesktopScreen) ? activeDesktopScreen : "home";
    }
    return CLIENT_VIEW_SCREENS.find(screen =>
        document.body.classList.contains(`mobile-app-screen-${screen}`)
    ) || "home";
}

function saveClientView() {
    if (!clientViewReady || clientViewRestoring || !currentUser?.id) return;
    try {
        const drawer = document.getElementById("client-message-drawer");
        localStorage.setItem(CLIENT_VIEW_KEY, JSON.stringify({
            userId: currentUser.id,
            savedAt: Date.now(),
            screen: getCurrentClientScreen(),
            scrollY: Math.round(window.scrollY || 0),
            date: selectedUpcomingDate || null,
            year: upcomingCalendarYear,
            month: upcomingCalendarMonth,
            messagesOpen: Boolean(drawer?.classList.contains("is-open"))
        }));
    } catch (error) { /* storage unavailable */ }
}

function waitForClientView(ms) {
    return new Promise(resolve => window.setTimeout(resolve, ms));
}

async function restoreClientView() {
    if (clientViewReady || clientViewRestoring) return;
    clientViewRestoring = true;

    try {
        // A push notification link decides where to go instead.
        if (window.location.search) return;

        const saved = JSON.parse(localStorage.getItem(CLIENT_VIEW_KEY) || "null");
        if (
            !saved ||
            !currentUser?.id ||
            saved.userId !== currentUser.id ||
            Date.now() - Number(saved.savedAt || 0) > CLIENT_VIEW_RESTORE_MS
        ) {
            return;
        }

        if (saved.date && /^\d{4}-\d{2}-\d{2}$/.test(saved.date)) {
            selectedUpcomingDate = saved.date;
            if (Number.isInteger(saved.year)) upcomingCalendarYear = saved.year;
            if (Number.isInteger(saved.month)) upcomingCalendarMonth = saved.month;
            renderUpcomingCalendar();
            if (!activeClientVisitReportId) renderSelectedUpcomingServices();
        }

        const screen = CLIENT_VIEW_SCREENS.includes(saved.screen) ? saved.screen : "home";

        if (screen !== "home") {
            if (desktopLayoutQuery.matches) {
                setDesktopScreen(screen);
            } else {
                await handleMobileAppTab(screen);
            }
        }

        await waitForClientView(350);

        if (saved.scrollY > 0) {
            window.scrollTo({ top: saved.scrollY, left: 0, behavior: "auto" });
        }

        if (saved.messagesOpen) {
            // Messages connect after the background refresh; wait up to 15 seconds.
            for (let i = 0; i < 60 && !clientConversation; i++) {
                await waitForClientView(250);
            }
            if (clientConversation) {
                if (!desktopLayoutQuery.matches) setActiveMobileAppTab("messages");
                await openClientMessaging();
                // Don't pop the keyboard up on its own.
                window.setTimeout(() => document.activeElement?.blur?.(), 250);
            }
        }
    } catch (error) {
        console.error("Restoring the last screen failed:", error);
    } finally {
        clientViewRestoring = false;
        clientViewReady = true;
        saveClientView();
    }
}

// ========================================
// CATCH UP WHEN THE APP COMES BACK
// ========================================
//
// Phones pause the live connection while the portal is in the
// background, and changes made during that time (a walk starting
// or finishing, a new report, a message) are never re-sent.
// Reload the latest whenever the portal comes back to the front
// or the internet comes back.
// ========================================

let clientLastCatchUpAt =
    0;

async function catchUpClientPortal() {
    if (
        document.hidden ||
        !currentUser?.id ||
        !document.getElementById("dashboard-content") ||
        Date.now() - clientLastCatchUpAt < 10000
    ) {
        return;
    }

    clientLastCatchUpAt = Date.now();

    try {
        await refreshUpcomingVisits();
        await refreshClientLiveWalks();
        if (!activeClientVisitReportId) renderSelectedUpcomingServices();
        void renderMobileHomeDashboard();
        void loadClientNotifications();
        if (clientConversation) {
            loadClientMessages().catch(error => console.error("Message catch-up failed:", error));
        }
        renderAccountCredit().catch(() => {});
        saveClientFastStart();
        console.log("Portal caught up after coming back.");
    } catch (error) {
        console.error("Portal catch-up failed:", error);
    }
}

if (document.getElementById("dashboard-content")) {
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) saveClientView();
        else void catchUpClientPortal();
    });
    window.addEventListener("online", () => { void catchUpClientPortal(); });
    window.addEventListener("pagehide", saveClientView);
    document.addEventListener("click", () => window.setTimeout(saveClientView, 400), true);
    window.setInterval(() => { if (!document.hidden) saveClientView(); }, 5000);
}

// Login, sign-up and other pages without the dashboard: show them right away.
if (!document.getElementById("dashboard-content")) {
    hidePawsSplash();
}

// ========================================
// CLIENT SERVICES — COMPACT CARDS + MODALS
// Paste ONCE at the bottom of portal.js.
// ========================================

(() => {
    if (window.pisClientServiceModalsInstalled) return;

    window.pisClientServiceModalsInstalled = true;

    let activeModal = null;
    let previousFocus = null;
    let inertElements = [];
    let resumeKey = null;
    let resumeScroll = 0;

    // ========================================
    // OPEN / CLOSE SERVICE DETAILS
    // ========================================

    function closeDetails(restoreFocus = true) {
        if (activeModal) {
            activeModal.hidden = true;
        }

        activeModal = null;

        document.body.classList.remove("csd-open");

        inertElements.forEach(element => {
            element.inert = false;
        });

        inertElements = [];

        if (restoreFocus && previousFocus?.isConnected) {
            previousFocus.focus({
                preventScroll: true
            });
        }
    }

    function openDetails(modal, focus = true) {
        if (!modal || activeModal === modal) return;

        closeDetails(false);

        previousFocus = document.activeElement;
        activeModal = modal;

        modal.hidden = false;

        document.body.classList.add("csd-open");

        // Keep existing delegated service actions connected.
        // Disable only the background around the open details.
        let branch = modal;

        while (
            branch.parentElement &&
            branch !== document.body
        ) {
            for (const sibling of branch.parentElement.children) {
                if (
                    sibling === branch ||
                    sibling.inert ||
                    sibling.matches(
                        "script, style, link, dialog, " +
                        ".client-report-lightbox, " +
                        ".client-cancellation-modal"
                    )
                ) {
                    continue;
                }

                sibling.inert = true;
                inertElements.push(sibling);
            }

            branch = branch.parentElement;
        }

        if (focus) {
            modal.querySelector(".csd-close").focus({
                preventScroll: true
            });
        }
    }

    // ========================================
    // BUILD COMPACT CARDS
    // ========================================

    function compactCards(container, visits) {
        const cards = [...container.children].filter(
            element => element.matches(".upcoming-service-card")
        );

        cards.forEach((card, index) => {
            const visit = visits[index];

            if (!visit) return;

            const key =
                `${visit.id}:` +
                (
                    visit.boarding_pickup_display_only
                        ? "pickup"
                        : "visit"
                );

            const title =
                card.querySelector(
                    ".pis-card-head strong, " +
                    ".upcoming-service-card-header strong"
                )?.textContent.trim() || "Service details";

            const status =
                card.querySelector(".service-status")
                    ?.textContent.trim() || "";

            const pets = [
                ...card.querySelectorAll(".service-pet-chip")
            ]
                .map(element => element.textContent.trim())
                .join(", ");

            const icon =
                card.querySelector(".pis-kind-icon");

            const themeClasses = [...card.classList].filter(
                name => name.startsWith("pis-kind")
            );

            const summary = document.createElement("button");

            summary.type = "button";

            summary.className = [
                "csd-summary",
                ...themeClasses
            ].join(" ");

            summary.setAttribute("aria-haspopup", "dialog");

            if (
                card.classList.contains(
                    "upcoming-service-card-completed"
                )
            ) {
                summary.classList.add("csd-complete");
            }

            if (
                card.classList.contains(
                    "upcoming-service-card-in-progress"
                )
            ) {
                summary.classList.add("csd-live");
            }

            summary.append(
                icon
                    ? icon.cloneNode(true)
                    : document.createElement("span")
            );

            const copy = document.createElement("span");
            copy.className = "csd-copy";

            const name = document.createElement("strong");
            name.textContent = title;

            const time = document.createElement("small");

            const boardingDates =
                card.querySelector(":scope > p");

            time.textContent =
                /board/i.test(visit.service_type || "") &&
                boardingDates
                    ? boardingDates.textContent
                    : visit.time_window || "Time arranged with you";

            const petLine = document.createElement("small");
            petLine.textContent = pets || "Pet not assigned";

            const badge = document.createElement("span");
            badge.className = "csd-status";
            badge.textContent = status;

            copy.append(name, time, petLine, badge);

            const arrow = document.createElement("span");
            arrow.className = "csd-arrow";
            arrow.textContent = "View";
            arrow.setAttribute("aria-hidden", "true");

            summary.append(copy, arrow);

            // ========================================
            // FULL DETAILS MODAL
            // ========================================

            const modal = document.createElement("div");

            modal.className = [
                "csd-overlay",
                ...themeClasses
            ].join(" ");

            modal.hidden = true;
            modal.dataset.csdKey = key;

            modal.innerHTML = `
                <section
                    class="csd-sheet"
                    role="dialog"
                    aria-modal="true"
                >
                    <header class="csd-header">
                        <div class="csd-header-copy">
                            <span class="csd-eyebrow">SERVICE DETAILS</span>
                            <h2></h2>
                            <p></p>
                        </div>

                        <button
                            type="button"
                            class="csd-close"
                            aria-label="Close service details"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2.5"
                                stroke-linecap="round"
                                aria-hidden="true"
                            >
                                <path d="M6 6l12 12M18 6L6 18"/>
                            </svg>
                        </button>
                    </header>

                    <div class="csd-body"></div>
                </section>
            `;

            const heading = modal.querySelector("h2");

            heading.id =
                `csd-title-${visit.id}-${index}`;

            heading.textContent = title;

            modal.querySelector("[role='dialog']")
                .setAttribute(
                    "aria-labelledby",
                    heading.id
                );

            modal.querySelector(".csd-header p").textContent = [
                formatLongDate(visit.visit_date),
                status
            ]
                .filter(Boolean)
                .join(" \u00b7 ");

            if (icon) {
                modal.querySelector(".csd-header")
                    .prepend(icon.cloneNode(true));
            }

            // Group only the original summary fields. Existing report mounts,
            // buttons and delegated handlers stay inside the original card.
            const detailCard = document.createElement("div");
            detailCard.className = "csd-detail-card";

            [...card.children].forEach(element => {
                if (element.matches(
                    ".upcoming-service-pets, .service-pet-chips, " +
                    ".upcoming-service-row, p"
                )) {
                    detailCard.appendChild(element);
                }
            });

                        if (detailCard.children.length) {
                card.prepend(detailCard);
            }

            // A visit that's happening shows its live card first (live-hero.js).
            const liveCard = card.querySelector(":scope > .pis-live");
            if (liveCard) {
                card.prepend(liveCard);
            }

            // Move the existing card instead of duplicating
            // report IDs or recreating its action buttons.
            card.before(summary, modal);

            modal.querySelector(".csd-body").append(card);

            summary.addEventListener("click", () => {
                openDetails(modal);
            });

            modal.querySelector(".csd-close")
                .addEventListener("click", () => {
                    closeDetails();
                });

            modal.addEventListener("click", event => {
                if (event.target === modal) {
                    closeDetails();
                }
            });

            // Keep the selected service open after a refresh.
            if (key === resumeKey) {
                openDetails(modal, false);

                previousFocus = summary;

                modal.querySelector(".csd-body").scrollTop =
                    resumeScroll;
            }
        });

        resumeKey = null;
    }

    // ========================================
    // KEYBOARD SUPPORT
    // ========================================

    document.addEventListener("keydown", event => {
        if (!activeModal) return;

        // Let an existing confirmation/photo/update popup
        // handle its own keyboard controls.
        if (
            document.querySelector(
                ".client-cancellation-modal, " +
                "dialog[open], " +
                ".client-report-lightbox-visible"
            )
        ) {
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            closeDetails();
            return;
        }

        if (event.key !== "Tab") return;

        const controls = [
            ...activeModal.querySelectorAll(
                "button, a[href], input, select, " +
                "textarea, [tabindex='0']"
            )
        ].filter(
            element =>
                !element.disabled &&
                element.getClientRects().length
        );

        const first = controls[0];
        const last = controls[controls.length - 1];

        if (
            event.shiftKey &&
            document.activeElement === first
        ) {
            event.preventDefault();
            last?.focus();
        } else if (
            !event.shiftKey &&
            document.activeElement === last
        ) {
            event.preventDefault();
            first?.focus();
        }
    });

    // ========================================
    // CONNECT TO EXISTING SERVICE RENDERING
    // ========================================

    const originalRender =
        renderSelectedUpcomingServices;

    const originalReportMount =
        getClientVisitReportMount;

    function selectedVisits() {
        return getClientBoardingCalendarEntries()
            .filter(
                visit =>
                    visit.visit_date === selectedUpcomingDate &&
                    String(visit.status || "")
                        .toLowerCase() !== "cancelled"
            )
            .sort(compareClientVisits);
    }

    renderSelectedUpcomingServices = function (...args) {
        resumeKey =
            activeModal?.dataset.csdKey || null;

        resumeScroll =
            activeModal?.querySelector(".csd-body")
                .scrollTop || 0;

        closeDetails(false);

        const result =
            originalRender.apply(this, args);

        const container = document.getElementById(
            "selected-upcoming-services"
        );

        if (container) {
            compactCards(container, selectedVisits());
        }

        return result;
    };

        // Home card and notification taps go straight into that visit's screen
    // (not the calendar, not a popup).
    window.openClientVisitScreen = function (visit) {
        if (!visit?.visit_date) return false;
        closeClientMessaging?.();
        openClientServiceDate(visit);
        const id = Number(visit.id);
        const overlays = [...document.querySelectorAll(".csd-overlay")];
        const modal = overlays.find(m => m.dataset.csdKey === `${id}:${visit.boarding_pickup_display_only ? "pickup" : "visit"}`) ||
            overlays.find(m => String(m.dataset.csdKey || "").startsWith(`${id}:`));
        if (!modal) {
            document.getElementById("selected-upcoming-services")?.scrollIntoView({ block: "start" });
            return false;
        }
        openDetails(modal);
        const body = modal.querySelector(".csd-body");
        if (body) body.scrollTop = 0;
        return true;
    };

    // A stay's visit to open: tonight's night, or the closest night of that stay.
    window.findClientBoardingNightVisit = function (stayId) {
        const stay = clientBoardingData.stays.find(s => s.id === stayId);
        if (!stay) return null;
        const nights = currentVisits.filter(v => v.booking_group_id === stay.booking_group_id &&
            String(v.status || "").toLowerCase() !== "cancelled")
            .sort((a, b) => String(a.visit_date).localeCompare(String(b.visit_date)));
        if (!nights.length) return null;
        const today = getLocalDateString();
        return nights.find(v => v.visit_date === today) ||
            (today > nights[nights.length - 1].visit_date ? nights[nights.length - 1] : nights[0]);
    };

    // Reports opened from Home or notifications also
    // open the correct service details automatically.
    getClientVisitReportMount = function (visitId) {
        const mount = document.getElementById(
            `client-visit-report-${Number(visitId)}`
        );

        const modal = mount?.closest(".csd-overlay");

        if (modal) {
            openDetails(modal);
            return mount;
        }

        return originalReportMount(visitId);
    };

    // Handle cards already rendered during startup.
    const existingContainer = document.getElementById(
        "selected-upcoming-services"
    );

    if (existingContainer) {
        compactCards(existingContainer, selectedVisits());
    }
})();

// ========================================
// DELETE ACCOUNT
// ========================================
//
// "Delete Account" (under Account Security) opens a confirmation.
// The client must type DELETE before the final button unlocks.
// Upcoming visits must be cancelled first; remaining credit is
// forfeited. The server (delete_my_account) erases personal info,
// keeps anonymized visit/payment history, and locks the login.
// ========================================

(function setupDeleteAccount() {

    const openButton = document.getElementById("delete-account-open");
    const modal = document.getElementById("delete-account-modal");
    if (!openButton || !modal) return;

    const input = document.getElementById("delete-account-confirm-input");
    const finalButton = document.getElementById("delete-account-final");
    const message = document.getElementById("delete-account-message");
    const blocked = document.getElementById("delete-account-blocked");
    const confirmArea = document.getElementById("delete-account-confirm-area");
    const creditLine = document.getElementById("delete-account-credit-line");

    let busy = false;
    let isBlocked = false;

    // Collapsible card, same as Account Security.
    const toggle = document.getElementById("delete-account-toggle");
    const content = document.getElementById("delete-account-content");
    toggle?.addEventListener("click", () => {
        const expanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!expanded));
        if (content) content.hidden = expanded;
    });

    function upcomingVisitCount() {
        const today = getLocalDateString();
        return (Array.isArray(currentVisits) ? currentVisits : []).filter(visit => {
            const status = String(visit.status || "").trim().toLowerCase();
            return String(visit.visit_date || "") >= today &&
                !visit.cancelled_at &&
                !visit.completed_at &&
                status !== "cancelled" &&
                status !== "completed";
        }).length;
    }

    function updateFinalButton() {
        finalButton.disabled =
            busy ||
            isBlocked ||
            String(input.value || "").trim().toUpperCase() !== "DELETE";
    }

    function setMessage(text, success = false) {
        message.textContent = text || "";
        message.classList.toggle("is-success", Boolean(success));
    }

    async function showCredit() {
        creditLine.hidden = true;
        try {
            const { data, error } = await supabaseClient.rpc("get_my_credit_balance");
            if (error) throw error;
            const balance = Number(data || 0);
            if (balance > 0 && !modal.hidden) {
                creditLine.textContent =
                    `Your remaining account credit of ${balance.toLocaleString("en-US", { style: "currency", currency: "USD" })} will be forfeited.`;
                creditLine.hidden = false;
            }
        } catch (error) {
            console.error("Delete account: credit check failed", error);
        }
    }

    function openModal() {
        busy = false;
        input.value = "";
        setMessage("");

        const upcoming = upcomingVisitCount();
        isBlocked = upcoming > 0;
        blocked.hidden = !isBlocked;
        confirmArea.hidden = isBlocked;
        if (isBlocked) {
            blocked.textContent =
                `You have ${upcoming} upcoming visit${upcoming === 1 ? "" : "s"}. ` +
                "Please cancel them first (Services → your visit → Cancel), then come back to delete your account.";
        }

        modal.hidden = false;
        document.body.classList.add("pis-delete-modal-open");
        updateFinalButton();
        void showCredit();

        window.setTimeout(() => {
            if (!isBlocked) input.focus();
            else modal.querySelector(".pis-delete-modal-cancel")?.focus();
        }, 50);
    }

    function closeModal() {
        if (busy) return;
        modal.hidden = true;
        document.body.classList.remove("pis-delete-modal-open");
        input.value = "";
        setMessage("");
        openButton.focus();
    }

    async function deleteAccount() {
        if (finalButton.disabled || busy) return;

        if (upcomingVisitCount() > 0) {
            openModal();
            return;
        }

        busy = true;
        updateFinalButton();
        input.disabled = true;
        modal.querySelectorAll("[data-delete-account-close]").forEach(el => { el.disabled = true; });
        setMessage("Deleting your account…");

        try {
            if (!navigator.onLine) throw new Error("You're offline. Connect to the internet and try again.");

            // The server commits the account change and photo cleanup jobs
            // together. Never delete files from the browser before this call.
            const { data, error } = await supabaseClient.rpc("delete_my_account");
            if (error) throw error;
            if (data?.deleted !== true) {
                throw new Error("Deletion could not be confirmed. Please try again.");
            }

            setMessage("Your account has been deleted.", true);

            // Stop this page treating the erased account as an active client.
            currentUser = null;
            currentProfile = null;
            currentPets = [];
            currentVisits = [];
            try {
                const signedOut = await supabaseClient.auth.signOut({ scope: "local" });
                if (signedOut.error) throw signedOut.error;
            }
            catch (e) { console.warn("Local sign-out could not be confirmed."); }

            try { clearClientFastStart(); } catch (e) { /* unavailable storage */ }
            const keys = [
                "pis-native-push-token", "pis-portal-last-active",
                "paws-in-stride-booking-draft", "pis-client-last-view",
                "sb-xyhndwopvlmnxjkthtkl-auth-token"
            ];
            for (const key of keys) {
                try { localStorage.removeItem(key); } catch (e) { /* unavailable storage */ }
                try { sessionStorage.removeItem(key); } catch (e) { /* unavailable storage */ }
            }
            // Cleanup continues on the server after this phone leaves.
            window.location.replace("./login.html");

        } catch (error) {
            console.error("Delete account error:", error);
            busy = false;
            input.disabled = false;
            modal.querySelectorAll("[data-delete-account-close]").forEach(el => { el.disabled = false; });
            setMessage(window.PisFormErrors ? PisFormErrors.serverText(error, "Your account could not be deleted. Please try again.") : "Your account could not be deleted. Please try again.");
            updateFinalButton();
        }
    }

    openButton.addEventListener("click", openModal);
    input.addEventListener("input", updateFinalButton);
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            void deleteAccount();
        }
    });
    finalButton.addEventListener("click", () => { void deleteAccount(); });
    modal.querySelectorAll("[data-delete-account-close]").forEach(el => el.addEventListener("click", closeModal));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !modal.hidden) closeModal();
    });

})();

// ========================================
// SHOW / HIDE ON THE CHANGE PASSWORD FIELDS
// ========================================
// Same as the login page, so you can check the new password
// you're typing. Both go back to hidden when you tap Update Password.
// ========================================

(() => {

    document.addEventListener("click", event => {

        const button =
            event.target.closest?.("[data-password-toggle]");

        if (!button) {
            return;
        }

        const input =
            document.getElementById(button.dataset.passwordToggle);

        if (!input) {
            return;
        }

        const showing =
            input.type === "password";

        input.type = showing ? "text" : "password";
        button.textContent = showing ? "Hide" : "Show";
        button.setAttribute("aria-label", showing ? "Hide password" : "Show password");

    });

    document
        .getElementById("change-password-form")
        ?.addEventListener(
            "submit",
            () => {
                document.querySelectorAll("[data-password-toggle]").forEach(button => {
                    const input = document.getElementById(button.dataset.passwordToggle);
                    if (input) input.type = "password";
                    button.textContent = "Show";
                    button.setAttribute("aria-label", "Show password");
                });
            },
            true
        );

})();
