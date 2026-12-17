pipeline {
  agent any

  options {
    timestamps()
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  stages {
    stage('Install dependencies') {
      steps {
        sh 'npm ci'
        sh 'npm ci --prefix services/api'
        sh 'npm ci --prefix services/worker'
      }
    }
    stage('Lint') {
      steps {
        sh 'npm run lint'
      }
    }
    stage('Test') {
      steps {
        sh 'npm test --prefix services/api'
        sh 'npm test --prefix services/worker'
        sh 'npm test --prefix services/frontend'
      }
    }
  }

  post {
    always {
      deleteDir()
    }
  }
}
