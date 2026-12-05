plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "pl.jjboss.iskra.s1"
    compileSdk = 35

    defaultConfig {
        applicationId = "pl.jjboss.iskra.s1"
        minSdk = 23 // Galaxy A3 (2016) ma Androida 7.0 = API 24; spike zostawia zapas na API 23
        targetSdk = 35
        versionCode = 1
        versionName = "0.1-s1"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // 19.3.0 ma minSdk 21; od 19.5.x biblioteka wymaga API 24 (Android 7.0).
    implementation("com.google.android.gms:play-services-nearby:19.3.0")
}
