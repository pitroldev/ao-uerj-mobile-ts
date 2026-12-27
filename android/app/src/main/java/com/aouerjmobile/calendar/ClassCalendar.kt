package com.aouerjmobile.calendar

import android.content.ContentProviderOperation
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.provider.CalendarContract
import android.provider.CalendarContract.Calendars
import android.provider.CalendarContract.Events
import org.json.JSONArray
import org.json.JSONObject

/**
 * The student's classes in the phone's calendar, in one local calendar owned by the app. Local
 * calendars never leave the phone (no Google account behind them).
 *
 * The app only holds WRITE_CALENDAR, so it can't read the student's agenda, not even this calendar:
 * its id is kept here, and whether it still exists comes from how many rows an update touches.
 *
 * Every class carries its id in _sync_id. That tells the classes apart from events the student adds
 * to this calendar (which have none), and a class the student deletes in the calendar app stays
 * deleted: the provider keeps the row, marked as deleted, and an update doesn't bring it back.
 */
internal object ClassCalendar {
  private const val PREFS = "class_calendar"
  private const val KEY_ID = "calendar_id"
  private const val ACCOUNT = "AO UERJ"
  private const val TITLE = "Aulas da UERJ"
  /** The accent of the light theme (src/themes). */
  private const val COLOR = 0xFF004891.toInt()
  private const val TIME_ZONE = "America/Sao_Paulo"
  /** Operations per batch: a term has about 150 classes, and a binder call has a size limit. */
  private const val BATCH = 100

  private val ACCOUNT_ARGS = arrayOf(ACCOUNT, CalendarContract.ACCOUNT_TYPE_LOCAL)
  private const val OUR_ACCOUNT = "${Calendars.ACCOUNT_NAME}=? AND ${Calendars.ACCOUNT_TYPE}=?"
  private const val CLASSES = "${Events.CALENDAR_ID}=? AND ${Events._SYNC_ID} IS NOT NULL"
  private const val STUDENT_EVENTS = "${Events.CALENDAR_ID}=? AND ${Events._SYNC_ID} IS NULL"
  private const val ONE_CLASS = "${Events.CALENDAR_ID}=? AND ${Events._SYNC_ID}=?"

  /** Leaves the calendar ready, without any class: a new one, or the current one emptied. */
  fun create(context: Context) {
    val current = savedId(context)
    if (current != null && exists(context, current)) {
      context.contentResolver.delete(events, CLASSES, arrayOf(current.toString()))
      return
    }
    // left behind by a previous install, which took the id with it
    context.contentResolver.delete(calendars, OUR_ACCOUNT, ACCOUNT_ARGS)
    val created =
        context.contentResolver.insert(
            calendars,
            ContentValues().apply {
              put(Calendars.ACCOUNT_NAME, ACCOUNT)
              put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
              put(Calendars.OWNER_ACCOUNT, ACCOUNT)
              put(Calendars.NAME, TITLE)
              put(Calendars.CALENDAR_DISPLAY_NAME, TITLE)
              put(Calendars.CALENDAR_COLOR, COLOR)
              put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER)
              put(Calendars.CALENDAR_TIME_ZONE, TIME_ZONE)
              put(Calendars.VISIBLE, 1)
              put(Calendars.SYNC_EVENTS, 1)
            },
        ) ?: error("The calendar was not created")
    save(context, ContentUris.parseId(created))
  }

  /** Applies the changes sent by JS; `false` when the calendar is gone (nothing is written). */
  fun apply(context: Context, changes: String): Boolean {
    val id = savedId(context) ?: return false
    if (!exists(context, id)) {
      save(context, null)
      return false
    }
    val json = JSONObject(changes)
    val calendar = id.toString()
    val operations = buildList {
      json.getJSONArray("remove").forEachObject { add(delete(calendar, it)) }
      json.getJSONArray("update").forEachObject { item ->
        add(
            ContentProviderOperation.newUpdate(events)
                .withSelection(ONE_CLASS, arrayOf(calendar, item.getString("id")))
                .withValues(values(item))
                .build()
        )
      }
      json.getJSONArray("add").forEachObject { item ->
        // the same changes can come twice (the app closed before JS saved the first time)
        add(delete(calendar, item))
        add(
            ContentProviderOperation.newInsert(events)
                .withValues(values(item))
                .withValue(Events.CALENDAR_ID, id)
                .withValue(Events._SYNC_ID, item.getString("id"))
                .build()
        )
      }
    }
    operations.chunked(BATCH).forEach {
      context.contentResolver.applyBatch(CalendarContract.AUTHORITY, ArrayList(it))
    }
    return true
  }

  /** Takes the classes out, and the calendar with them unless the student put events in it. */
  fun remove(context: Context) {
    val id = savedId(context) ?: return
    val calendar = arrayOf(id.toString())
    context.contentResolver.delete(events, CLASSES, calendar)
    // a harmless update, only for its count: the app can't query
    val nothing = ContentValues().apply { putNull(Events.SYNC_DATA1) }
    if (context.contentResolver.update(events, nothing, STUDENT_EVENTS, calendar) > 0) return
    context.contentResolver.delete(calendars, OUR_ACCOUNT, ACCOUNT_ARGS)
    save(context, null)
  }

  /**
   * The account is part of the match: if the calendar storage was cleared, another account's calendar
   * may now have this id. And it comes first: the provider reads whatever follows a leading "_id=" as
   * a number.
   */
  private fun exists(context: Context, id: Long): Boolean {
    val same = ContentValues().apply { put(Calendars.CALENDAR_DISPLAY_NAME, TITLE) }
    return context.contentResolver.update(
        calendars,
        same,
        "$OUR_ACCOUNT AND ${Calendars._ID}=?",
        arrayOf(*ACCOUNT_ARGS, id.toString()),
    ) > 0
  }

  private fun delete(calendar: String, item: JSONObject): ContentProviderOperation =
      ContentProviderOperation.newDelete(events)
          .withSelection(ONE_CLASS, arrayOf(calendar, item.getString("id")))
          .build()

  private fun values(item: JSONObject) =
      ContentValues().apply {
        put(Events.TITLE, item.getString("title"))
        put(Events.EVENT_LOCATION, item.getString("location"))
        put(Events.DESCRIPTION, item.getString("notes"))
        put(Events.DTSTART, item.getLong("start"))
        put(Events.DTEND, item.getLong("end"))
        put(Events.EVENT_TIMEZONE, TIME_ZONE)
      }

  private inline fun JSONArray.forEachObject(action: (JSONObject) -> Unit) {
    for (index in 0 until length()) action(getJSONObject(index))
  }

  private val calendars = asSyncAdapter(Calendars.CONTENT_URI)
  private val events = asSyncAdapter(Events.CONTENT_URI)

  /** Only a sync adapter may create a local calendar and write _sync_id. */
  private fun asSyncAdapter(uri: Uri): Uri =
      uri.buildUpon()
          .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
          .appendQueryParameter(Calendars.ACCOUNT_NAME, ACCOUNT)
          .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
          .build()

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun savedId(context: Context): Long? =
      prefs(context).getLong(KEY_ID, -1).takeIf { it >= 0 }

  private fun save(context: Context, id: Long?) {
    val editor = prefs(context).edit()
    if (id == null) editor.remove(KEY_ID) else editor.putLong(KEY_ID, id)
    editor.commit()
  }
}
