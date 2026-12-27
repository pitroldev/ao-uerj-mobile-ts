package com.aouerjmobile.calendar

import android.Manifest.permission.WRITE_CALENDAR
import android.content.pm.PackageManager.PERMISSION_GRANTED
import androidx.core.content.ContextCompat
import com.aouerjmobile.specs.NativeClassCalendarSpec
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * The classes in the phone's calendar, for JS (spec: src/specs/NativeClassCalendar.ts). The writes run
 * on one background thread, in order: a term is some 150 events.
 */
class ClassCalendarModule(reactContext: ReactApplicationContext) :
    NativeClassCalendarSpec(reactContext) {

  private val executor: ExecutorService = Executors.newSingleThreadExecutor()

  override fun permission(promise: Promise) {
    val state = ContextCompat.checkSelfPermission(reactApplicationContext, WRITE_CALENDAR)
    promise.resolve(if (state == PERMISSION_GRANTED) "granted" else "denied")
  }

  /** The dialog comes from PermissionsAndroid, in JS. */
  override fun requestPermission(promise: Promise) = permission(promise)

  override fun create(promise: Promise) = run(promise) {
    ClassCalendar.create(reactApplicationContext)
    null
  }

  override fun apply(changes: String, promise: Promise) = run(promise) {
    ClassCalendar.apply(reactApplicationContext, changes)
  }

  override fun remove(promise: Promise) = run(promise) {
    ClassCalendar.remove(reactApplicationContext)
    null
  }

  override fun googleCalendar(promise: Promise) = run(promise) {
    GoogleCalendar.role(reactApplicationContext)
  }

  override fun openGoogleCalendar(promise: Promise) = run(promise) {
    GoogleCalendar.openSettings(reactApplicationContext)
  }

  override fun invalidate() {
    executor.shutdown()
    super.invalidate()
  }

  private fun run(promise: Promise, block: () -> Any?) {
    executor.execute {
      try {
        promise.resolve(block())
      } catch (error: Exception) {
        // no permission, no calendar storage on the phone, malformed changes
        promise.reject(E_CALENDAR, error.message, error)
      }
    }
  }

  companion object {
    const val NAME = NativeClassCalendarSpec.NAME
    private const val E_CALENDAR = "E_CLASS_CALENDAR"
  }
}
