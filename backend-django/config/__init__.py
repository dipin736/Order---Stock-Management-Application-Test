import pymysql

pymysql.install_as_MySQLdb()
if pymysql.version_info < (2, 2, 1):
    pymysql.version_info = (2, 2, 1, "final", 0)
