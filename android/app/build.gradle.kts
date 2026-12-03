import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

fun readRootVersion(): String {
    val pkg = file("../package.json")
    if (pkg.exists()) {
        val json = JsonSlurper().parseText(pkg.readText()) as Map<*, *>
        val v = json["version"]?.toString()?.trim()
        if (!v.isNullOrEmpty()) return v
    }
    return "0.0.2"
}

fun toVersionCode(semver: String): Int {
    val parts = semver.removePrefix("v").split("-")[0].split(".")
    val major = parts.getOrNull(0)?.toIntOrNull() ?: 0
    val minor = parts.getOrNull(1)?.toIntOrNull() ?: 0
    val patch = parts.getOrNull(2)?.toIntOrNull() ?: 2
    return maxOf(1, major * 10000 + minor * 100 + patch)
}

val appVersionName = (System.getenv("APP_VERSION") ?: readRootVersion()).removePrefix("v")
val appVersionCode = toVersionCode(appVersionName)
val ownGithubRepo = (System.getenv("GITHUB_REPOSITORY") ?: "kaiaum01/KPlayer-Flix").trim()
val defaultServerUrl = (System.getenv("FLIX_SERVER_URL") ?: "").trim()

android {
    namespace = "com.flixlauncher.tv"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.flixlauncher.tv"
        minSdk = 24
        targetSdk = 34
        versionCode = appVersionCode
        versionName = appVersionName

        buildConfigField("String", "GITHUB_REPO", "\"$ownGithubRepo\"")
        buildConfigField("String", "DEFAULT_SERVER_URL", "\"$defaultServerUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            signingConfig = if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            isDebuggable = true
        }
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
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("androidx.leanback:leanback:1.0.0")
}
