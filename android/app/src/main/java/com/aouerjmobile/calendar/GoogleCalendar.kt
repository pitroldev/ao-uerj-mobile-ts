package com.aouerjmobile.calendar

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager.MATCH_DEFAULT_ONLY
import android.provider.CalendarContract

/**
 * Google Calendar hides the calendars of other apps until the student turns their account on, in its
 * settings (a guard against calendar spam). That choice stays inside Google Calendar: the app can
 * neither read nor make it, only say what is missing and open the screen.
 */
internal object GoogleCalendar {
  private const val PACKAGE = "com.google.android.calendar"

  /**
   * "main": it opens the phone's calendar. "other": it is installed, but another app does (or the
   * student picks one every time). "none": not installed. Seen through <queries> in the manifest.
   */
  fun role(context: Context): String {
    val day = CalendarContract.CONTENT_URI.buildUpon().appendPath("time").appendPath("0").build()
    val open = Intent(Intent.ACTION_VIEW, day)
    val packages = context.packageManager
    val main = packages.resolveActivity(open, MATCH_DEFAULT_ONLY)
    if (main?.activityInfo?.packageName == PACKAGE) return "main"
    val all = packages.queryIntentActivities(open, MATCH_DEFAULT_ONLY)
    return if (all.any { it.activityInfo.packageName == PACKAGE }) "other" else "none"
  }

  /** Opens its settings, one tap away from the accounts; `false` when it has no such screen. */
  fun openSettings(context: Context): Boolean =
      try {
        // the one action through which other apps can open those settings
        context.startActivity(
            Intent(Intent.ACTION_MANAGE_NETWORK_USAGE)
                .setPackage(PACKAGE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        true
      } catch (_: ActivityNotFoundException) {
        false
      }
}
