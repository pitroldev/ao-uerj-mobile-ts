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
  /// aqui: no Jest, o módulo nativo é falso. As esperas são longas porque, num simulador novo, um
  /// pedido do iOS já levou 50 segundos para aparecer.
  @MainActor
  func testTakesTheClassesToTheCalendar() throws {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.aouerjmobile")
    let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    let calendar = XCUIApplication(bundleIdentifier: "com.apple.mobilecal")
    app.launch()
    let user = app.textFields["Matrícula"]
    XCTAssertTrue(user.waitForExistence(timeout: 45), app.debugDescription)
    fill(user, with: "123456")
    fill(app.secureTextFields["Senha"], with: "aouerj-demo")
    app.buttons["Entrar"].tap()
    let understood = app.buttons["Entendi"]
    XCTAssertTrue(understood.waitForExistence(timeout: 60), app.debugDescription)

    // O iOS oferece salvar a senha segundos ou minutos depois do login, e a oferta cobre o app até
    // alguém responder, sem o XCTest notar. Aberto de novo, já com a conta, o app não a recebe.
    app.launch()
    XCTAssertTrue(understood.waitForExistence(timeout: 60), app.debugDescription)
    understood.tap()

    let take = app.buttons["Levar para o calendário"]
    XCTAssertTrue(take.waitForExistence(timeout: 30), app.debugDescription)
    for _ in 0..<12 where !take.isHittable { app.swipeUp() }
    take.tap()
    let add = app.buttons["Adicionar aulas"]
    XCTAssertTrue(add.waitForExistence(timeout: 10), app.debugDescription)
    capture("04-levar-aulas", app)
    add.tap()

    let allow = springboard.buttons["Allow Full Access"]
    XCTAssertTrue(allow.waitForExistence(timeout: 120), springboard.debugDescription)
    capture("05-pedido-de-acesso", springboard)
    allow.tap()
    let show = app.buttons["Ver no calendário"]
    XCTAssertTrue(show.waitForExistence(timeout: 60), app.debugDescription)
    capture("06-aulas-no-calendario", app)

    // toda aula da demonstração tem sala, e nenhum evento que já vem no simulador tem
    let lesson = calendar.descendants(matching: .any)
      .matching(NSPredicate(format: "label CONTAINS 'Sala '")).firstMatch
    show.tap()
    XCTAssertTrue(calendar.wait(for: .runningForeground, timeout: 60))
    XCTAssertTrue(lesson.waitForExistence(timeout: 60), calendar.debugDescription)
    capture("07-calendario", calendar)

    app.activate()
    app.buttons["Tirar do calendário"].tap()
    XCTAssertTrue(take.waitForExistence(timeout: 60), app.debugDescription)
    capture("08-aulas-tiradas", app)
    calendar.activate()
    XCTAssertTrue(lesson.waitForNonExistence(timeout: 30), calendar.debugDescription)
    capture("09-calendario-sem-aulas", calendar)
  }

  /// O teclado do simulador às vezes engole uma tecla: aí, apaga e escreve de novo.
  @MainActor
  private func fill(_ field: XCUIElement, with text: String) {
    field.tap()
    for _ in 0..<3 {
      field.typeText(text)
      let typed = (field.value as? String)?.count ?? 0
      if typed == text.count { return }
      field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: typed))
    }
  }

  @MainActor
  private func capture(_ name: String, _ app: XCUIApplication) {
    let image = XCTAttachment(screenshot: app.screenshot())
    image.name = name
    image.lifetime = .keepAlways
    add(image)
  }
}
