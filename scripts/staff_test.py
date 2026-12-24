"""Only for fresh, isolated Playwright contexts with synthetic data."""
def staff(page,role='teacher'):
    page.wait_for_function('!!window.manovikas')
    if page.evaluate('window.manovikas.auth.state()')['required']:
        page.get_by_label('New teacher password').fill('synthetic-teacher')
        page.get_by_label('New admin password').fill('synthetic-admin')
        page.get_by_role('button',name='Create accounts').click()
    if page.evaluate('window.manovikas.auth.session()'):
        page.evaluate('window.manovikas.auth.logout()')
        page.reload()
    page.locator('#username').fill(role)
    page.locator('#password').fill('synthetic-'+role)
    page.get_by_role('button',name='Sign in',exact=True).click()
    page.locator('.lab-mark' if role=='admin' else '.sidebar').wait_for(timeout=18000)
def tab(p,name):
    p.locator('.lab aside nav button').filter(has_text=name).click()
