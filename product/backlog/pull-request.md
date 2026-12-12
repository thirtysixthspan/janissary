<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* organize the code for each rule in its own file when all the code fits in a single file, otherwise in a directory when there are multiple files. the file or directory should be named after the rule.  

* add a minimum_files configuration that requires there to be at least n number of files containing the matching text to fail the rule. set the default to 3

* the following parameters should be configurable by passing an object to the rule in the config:
MINIMUM_WORDS = 30
MINIMUM_SHARED_TRIGRAMS = 10
MERGE_THRESHOLD = 0.55
RELATED_THRESHOLD = 0.35
MINIMUM_FILES = 3
