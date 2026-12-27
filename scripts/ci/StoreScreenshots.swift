import XCTest

final class StoreScreenshots: XCTestCase {
  @MainActor
  func testPublicMap() throws {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.aouerjmobile")
    app.launch()
    let explore = app.buttons["Explorar o mapa"]
    XCTAssertTrue(explore.waitForExistence(timeout: 45), app.debugDescription)
    capture("01-login", app)
    explore.tap()

    let search = app.textFields["Buscar sala ou lugar"]
    XCTAssertTrue(search.waitForExistence(timeout: 20), app.debugDescription)
    XCTAssertTrue(app.buttons["Ampliar mapa"].waitForExistence(timeout: 20))
    capture("02-mapa", app)

    let libraries = app.buttons["Bibliotecas"]
    if libraries.exists {
      libraries.tap()
      capture("03-bibliotecas", app)
    }
  }

  /// Leva as aulas da conta de demonstração para o Calendário e as tira de lá. O EventKit só roda
  /// aqui: no Jest, o módulo nativo é falso.
  @MainActor
  func testTakesTheClassesToTheCalendar() throws {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.aouerjmobile")
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    app.launch()
    let user = app.textFields["Matrícula"]
    XCTAssertTrue(user.waitForExistence(timeout: 45), app.debugDescription)
    user.tap()
    user.typeText("123456")
    app.secureTextFields["Senha"].tap()
    app.secureTextFields["Senha"].typeText("aouerj-demo")
    app.buttons["Entrar"].tap()

    // a apresentação do app, na primeira entrada, e a oferta do iOS de guardar a senha
    let presented = app.buttons["Entendi"].waitForExistence(timeout: 30)
    for offer in [springboard.buttons["Not Now"], app.buttons["Not Now"]] where offer.exists {
      offer.tap()
    }
    if presented { app.buttons["Entendi"].tap() }

    let take = app.buttons["Levar para o calendário"]
    XCTAssertTrue(take.waitForExistence(timeout: 30), app.debugDescription)
    for _ in 0..<12 where !take.isHittable { app.swipeUp() }
    take.tap()
    XCTAssertTrue(app.buttons["Adicionar aulas"].waitForExistence(timeout: 10), app.debugDescription)
    capture("04-levar-aulas", app)
    app.buttons["Adicionar aulas"].tap()

    let allow = springboard.buttons["Allow Full Access"]
    XCTAssertTrue(allow.waitForExistence(timeout: 20), springboard.debugDescription)
    capture("05-pedido-de-acesso", springboard)
    allow.tap()
    let show = app.buttons["Ver no calendário"]
    XCTAssertTrue(show.waitForExistence(timeout: 30), app.debugDescription)
    capture("06-aulas-no-calendario", app)

    // na primeira vez, o Calendário se apresenta no lugar do dia pedido
    let calendar = XCUIApplication(bundleIdentifier: "com.apple.mobilecal")
    show.tap()
    XCTAssertTrue(calendar.wait(for: .runningForeground, timeout: 20))
    if calendar.buttons["Continue"].waitForExistence(timeout: 10) {
      calendar.buttons["Continue"].tap()
      app.activate()
      show.tap()
      XCTAssertTrue(calendar.wait(for: .runningForeground, timeout: 20))
    }
    sleep(3)
    capture("07-calendario", calendar)

    app.activate()
    app.buttons["Tirar do calendário"].tap()
    XCTAssertTrue(take.waitForExistence(timeout: 30), app.debugDescription)
    capture("08-aulas-tiradas", app)
  }

  @MainActor
  private func capture(_ name: String, _ app: XCUIApplication) {
    let image = XCTAttachment(screenshot: app.screenshot())
    image.name = name
    image.lifetime = .keepAlways
    add(image)
  }
}
